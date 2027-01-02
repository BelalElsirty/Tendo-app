-- Finish account deletion inside the database.
--
-- Until now the purge functions existed but nothing ran them: a deleted account was hidden,
-- but its personal rows and its login (the email in auth.users) stayed forever. The plan was a
-- scheduled Edge Function holding the service-role key. A pg_cron job does the same work with
-- no key to store and nothing to deploy outside the migrations.

-- The purge now also removes the login. Profiles no longer reference auth.users (see
-- 20261218000100_accounts.sql), so the "Former member" tombstone stays for group history.
-- Deleting the row signs the user out everywhere: Supabase cascades it to their identities,
-- sessions and refresh tokens.
create or replace function private.purge_account(u uuid) returns void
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
  delete from auth.users where id = u;
end $$;
revoke execute on function private.purge_account(uuid) from public, anon, authenticated;

-- Run the purge daily at 03:17 UTC. pg_cron ships with Supabase. Plain Postgres (CI and the
-- local rules check) doesn't have it, so scheduling is skipped there and the tests call
-- private.purge_due_accounts() directly.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('tendo-purge-deleted-accounts', '17 3 * * *',
                          'select private.purge_due_accounts()');
  else
    raise notice 'pg_cron not available: deleted accounts will not be purged on a schedule';
  end if;
end $$;
