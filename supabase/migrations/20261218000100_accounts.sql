-- Accounts: profile columns users may change, a row set created at signup, references that must stay
-- inside one user's data, and account deletion that keeps group history as "Former member".

-- ── Profiles: users edit their settings, not their bookkeeping ──────────────
-- The own-row policy let users write any column. Setting username_changed_at back to 1970 and then
-- renaming skipped the 30-day cooldown, since the trigger trusts the stored date; deactivated_at,
-- started_on and age_confirmed were equally writable. Bookkeeping columns are now server-only.
revoke insert, update on profiles from anon, authenticated;
grant update (display_name, username, status, timezone, day_end, day_end_custom, success_threshold, tone, theme)
  on profiles to authenticated;

-- ── Signup creates the user's rows ──────────────────────────────────────────
-- Without a privacy_settings row nobody could ever nudge the user (accepts_nudge reads it), and the
-- app would have to create three rows itself. One trigger on auth.users does it atomically.
create function private.on_signup() returns trigger
language plpgsql security definer set search_path = public, private as $$
begin
  insert into profiles (id, display_name, age_confirmed)
    values (new.id,
            coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'name'), 60), ''), 'Tendo user'),
            coalesce((new.raw_user_meta_data ->> 'age_confirmed')::boolean, false));
  insert into privacy_settings (user_id) values (new.id);
  insert into notification_prefs (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.on_signup();

-- ── References stay inside the owner's data ─────────────────────────────────
-- Foreign-key checks ignore RLS, so `commitment_id references commitments` accepted anyone's
-- commitment id. Keying the reference on (id, user_id) makes "it's mine" part of the constraint.
alter table commitments add constraint commitments_id_user unique (id, user_id);

alter table day_entries drop constraint day_entries_commitment_id_fkey;
alter table day_entries add constraint day_entries_commitment_fkey
  foreign key (commitment_id, user_id) references commitments (id, user_id) on delete cascade;

-- SET NULL on just priority_id (Postgres 15+): nulling the whole pair would null user_id too.
alter table days drop constraint days_priority_id_fkey;
alter table days add constraint days_priority_fkey
  foreign key (priority_id, user_id) references commitments (id, user_id) on delete set null (priority_id);

-- ── Account deletion: deactivate now, purge later, keep group history ───────
-- Every table cascaded from profiles, so deleting a user would also erase their part in group
-- history, where the spec says "Former member". The profile row now outlives the login as a
-- scrubbed tombstone, so it must no longer be deleted along with auth.users.
alter table profiles drop constraint profiles_id_fkey;
-- Its own column, not a name check: a user could call themselves "Former member".
alter table profiles add column purged_at timestamptz;

-- Step 1, by the user: immediate. They leave their groups and vanish from search and profile cards.
create function public.request_account_deletion() returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  update profiles set deactivated_at = coalesce(deactivated_at, now()) where id = auth.uid();
  update group_members set status = 'left' where user_id = auth.uid() and status = 'active';
end $$;
revoke execute on function public.request_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;

-- Step 2, by the scheduled purge (service role), within 7 days: personal data goes, the profile
-- becomes "Former member", and what the user did in groups stays attributed to that tombstone.
-- The Edge Function then deletes the auth.users row (the email). Not callable by users.
create function private.purge_account(u uuid) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  delete from commitments        where user_id = u;  -- schedules and entries cascade
  delete from days               where user_id = u;  -- items, corrections, reflections cascade
  delete from travel_periods     where user_id = u;
  delete from privacy_settings   where user_id = u;
  delete from notification_prefs where user_id = u;
  delete from entitlements       where user_id = u;
  delete from export_requests    where user_id = u;
  delete from blocks             where blocker_id = u or blocked_id = u;
  delete from friend_requests    where from_id = u or to_id = u;
  delete from friendships        where user_a = u or user_b = u;
  delete from nudges             where sender_id = u or recipient_id = u;
  update shared_participants set linked_commitment_id = null where user_id = u;
  update profiles set display_name = 'Former member', username = null, status = null,
                      deactivated_at = coalesce(deactivated_at, now()), purged_at = now()
    where id = u;
end $$;
revoke execute on function private.purge_account(uuid) from public, anon, authenticated;

-- Everyone deactivated at least 7 days ago and not yet scrubbed; for the scheduled job.
create function private.purge_due_accounts() returns integer
language plpgsql security definer set search_path = public, private as $$
declare u uuid; n int := 0;
begin
  for u in select id from profiles
           where deactivated_at < now() - interval '7 days' and purged_at is null loop
    perform private.purge_account(u);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function private.purge_due_accounts() from public, anon, authenticated;
