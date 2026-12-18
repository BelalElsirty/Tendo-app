-- Security hardening for the initial schema.
--
-- Row-Level Security decides WHICH rows a user can touch, never WHICH COLUMNS. Several "own row"
-- policies therefore let users rewrite fields only the server should set (roles, scores, request
-- state). The pattern used throughout:
--   * column grants say what a user may change,
--   * RLS says which rows,
--   * SECURITY DEFINER functions do anything that needs a lock, the server's clock, or more than
--     one write in a single transaction.
-- supabase/tests/rules.sql replays each attack this migration closes.

-- ── Helper functions leave the API ───────────────────────────────────────────
-- These read past RLS (SECURITY DEFINER). In `public`, Supabase also serves them at /rpc, where
-- anyone could ask "did X block Y?" or "is X in group G?". They can't simply lose EXECUTE: policies
-- call them with the caller's privileges. A schema the API doesn't expose keeps them callable from
-- policies but unreachable from outside. Policies refer to functions by OID, so they follow the move.
create schema if not exists private;
grant usage on schema private to anon, authenticated;

alter function public.is_blocked_between(uuid, uuid) set schema private;
alter function public.are_friends(uuid, uuid)        set schema private;
alter function public.is_active_member(uuid, uuid)   set schema private;
alter function public.shares_group(uuid, uuid)       set schema private;
alter function public.has_pro(uuid)                  set schema private;
alter function public.visible_weekly_score(uuid)     set search_path = public, private;

-- ── The user's Tendo day, on the server's clock ─────────────────────────────
-- Mirrors app/src/domain/dates.ts (dayEndOffset, tendoDate) so server-stamped dates match the app.
create function private.day_end_offset(day_end text, custom time) returns integer
language sql immutable set search_path = public, private as $$
  select coalesce(case day_end
    when '11:00 PM' then -60
    when 'Midnight' then 0
    when '1:00 AM'  then 60
    when '2:00 AM'  then 120
    when '3:00 AM'  then 180
    when 'Custom'   then
      case when extract(hour from custom) < 12
        then (extract(hour from custom) * 60 + extract(minute from custom))::int
        else (extract(hour from custom) * 60 + extract(minute from custom))::int - 1440 end
  end, 0);
$$;

create function private.tendo_today(u uuid) returns date
language sql stable security definer set search_path = public, private as $$
  select ((now() at time zone p.timezone) - make_interval(mins => private.day_end_offset(p.day_end, p.day_end_custom)))::date
  from profiles p where p.id = u;
$$;

create function private.tendo_day_ends_at(u uuid) returns timestamptz
language sql stable security definer set search_path = public, private as $$
  select ((private.tendo_today(u) + 1)::timestamp + make_interval(mins => private.day_end_offset(p.day_end, p.day_end_custom)))
         at time zone p.timezone
  from profiles p where p.id = u;
$$;

-- ── Group membership: members may only mute ─────────────────────────────────
-- The self_mute policy picked the right row but allowed any column, so a member could set
-- role = 'admin'. Roles, status and moves between groups belong to Edge Functions.
revoke update on group_members from anon, authenticated;
grant update (muted) on group_members to authenticated;

-- Count-then-insert let two simultaneous joins both pass the 12-member and 2-group limits.
-- Row locks taken in a fixed order (user, then group) serialise competing joins without deadlocks.
create or replace function enforce_group_limits() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare mine int; members int;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    perform 1 from profiles where id = new.user_id for update;
    perform 1 from groups where id = new.group_id for update;
    select count(*) into mine from group_members where user_id = new.user_id and status = 'active';
    if mine >= 2 and not private.has_pro(new.user_id) then raise exception 'free_group_limit'; end if;
    select count(*) into members from group_members where group_id = new.group_id and status = 'active';
    if members >= 12 then raise exception 'group_full'; end if;
  end if;
  return new;
end $$;

-- ── Friend requests ─────────────────────────────────────────────────────────
-- The update policy let either party change any column: a sender could point the request at
-- someone who had blocked them and mark it accepted. Now the sender may only cancel, and the
-- recipient answers through respond_friend_request(), which also creates the friendship.
drop policy answer on friend_requests;
drop policy send on friend_requests;
revoke update on friend_requests from anon, authenticated;
grant update (state) on friend_requests to authenticated;

create policy send on friend_requests for insert
  with check (from_id = auth.uid() and state = 'pending' and not private.is_blocked_between(from_id, to_id));
create policy cancel on friend_requests for update
  using (from_id = auth.uid() and state = 'pending')
  with check (from_id = auth.uid() and state = 'cancelled');

-- Accepting must flip the request AND insert the friendship. Two client writes can half-succeed;
-- one function runs both in one transaction, with the row locked against a concurrent answer.
create function public.respond_friend_request(request uuid, accept boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare r friend_requests;
begin
  select * into r from friend_requests where id = request for update;
  -- Same error whether the request doesn't exist or isn't yours: nothing to learn by probing ids.
  if not found or r.to_id is distinct from auth.uid() then raise exception 'request_not_found'; end if;
  if r.state <> 'pending' then raise exception 'request_not_pending'; end if;
  if accept and private.is_blocked_between(r.from_id, r.to_id) then raise exception 'request_not_found'; end if;
  update friend_requests set state = case when accept then 'accepted' else 'declined' end::request_state where id = request;
  if accept then
    insert into friendships (user_a, user_b) values (least(r.from_id, r.to_id), greatest(r.from_id, r.to_id))
      on conflict do nothing;
  end if;
end $$;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;

-- ── Days: users log their day, the server scores it ─────────────────────────
-- Owners could write score, success, status and closed_at, and the weekly score friends see is
-- read straight from those columns. Users keep the fields that are theirs (mood, check-in,
-- priority); closing a day is the server's job. Deleting days is also off: it reset the recovery
-- allowance. (A user can still claim a commitment they didn't do; the aim is that every number
-- others see is computed from entries, not typed in.)
revoke insert, update, delete on days from anon, authenticated;
grant insert (user_id, date, timezone, mood, mood_edited, checkin_done, priority_id) on days to authenticated;
grant update (mood, mood_edited, checkin_done, priority_id) on days to authenticated;

-- Recovery days: today only (on the server's clock, in the user's timezone and day end), two per
-- quarter. Locking the profile row serialises two simultaneous requests, so both can't pass the count.
create function public.take_recovery_day() returns date
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  tz text;
  day date;
  existing days;
  used int;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  select timezone into tz from profiles where id = me for update;
  if not found then raise exception 'no_profile'; end if;
  day := private.tendo_today(me);
  select * into existing from days where user_id = me and date = day;
  if found and existing.recovery then return day; end if;
  if found and existing.closed_at is not null then raise exception 'recovery_after_close'; end if;
  select count(*) into used from days
    where user_id = me and recovery and date_trunc('quarter', date) = date_trunc('quarter', day);
  if used >= 2 then raise exception 'recovery_allowance_used'; end if;
  insert into days (user_id, date, timezone, recovery) values (me, day, tz, true)
    on conflict (user_id, date) do update set recovery = true;
  return day;
end $$;
revoke execute on function public.take_recovery_day() from public, anon;
grant execute on function public.take_recovery_day() to authenticated;

-- ── Shared commitments ──────────────────────────────────────────────────────
-- Participants answer an invitation; they can't move their row to another shared commitment, and a
-- "Count for both" link must point at one of their own commitments.
drop policy respond on shared_participants;
revoke update on shared_participants from anon, authenticated;
grant update (accepted_at, declined_at, linked_commitment_id) on shared_participants to authenticated;
create policy respond on shared_participants for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (linked_commitment_id is null or exists (
    select 1 from commitments c where c.id = linked_commitment_id and c.user_id = auth.uid())));

-- shared_entries only checked user_id, so anyone could log check-ins for any group's commitment, on
-- any date. Now: an accepted participant, still an active member, within the commitment's dates, and
-- not ahead of their own Tendo day.
create function private.can_log_shared(s uuid, d date) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (
    select 1 from shared_commitments sc
    join shared_participants sp on sp.shared_id = sc.id and sp.user_id = auth.uid()
    where sc.id = s
      and sp.accepted_at is not null and sp.declined_at is null
      and private.is_active_member(sc.group_id, auth.uid())
      and d >= sc.start_date and (sc.end_date is null or d <= sc.end_date)
      and d <= private.tendo_today(auth.uid()));
$$;

drop policy own_write on shared_entries;
revoke update, delete on shared_entries from anon, authenticated;
grant update (state) on shared_entries to authenticated;
create policy own_read on shared_entries for select using (user_id = auth.uid());
create policy own_insert on shared_entries for insert
  with check (user_id = auth.uid() and private.can_log_shared(shared_id, date));
create policy own_update on shared_entries for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and private.can_log_shared(shared_id, date));

-- ── Public profile surface: signed-in users only ────────────────────────────
-- With no session, auth.uid() is null, is_blocked_between(x, null) is false, and the view listed
-- every user. It now needs a session, and the anon role loses access to it entirely.
create or replace view profile_cards with (security_invoker = false) as
  select p.id, p.display_name, p.username, p.status
  from profiles p
  where auth.uid() is not null and p.deactivated_at is null and not private.is_blocked_between(p.id, auth.uid());
revoke all on profile_cards from anon;

-- ── Nudges ──────────────────────────────────────────────────────────────────
-- The send policy read the recipient's privacy_settings in a subquery. Subqueries inside a policy
-- are filtered by RLS too, and privacy settings are owner-only, so every nudge was refused. A
-- SECURITY DEFINER check can read the setting without exposing it.
create function private.accepts_nudge(recipient uuid, sender uuid) returns boolean
language sql stable security definer set search_path = public, private as $$
  select coalesce((
    select case ps.nudges_from
             when 'friends' then private.are_friends(sender, recipient)
             when 'groups'  then private.shares_group(sender, recipient)
             else false end
    from privacy_settings ps where ps.user_id = recipient), false);
$$;

drop policy send on nudges;
create policy send on nudges for insert with check (
  sender_id = auth.uid()
  and not private.is_blocked_between(sender_id, recipient_id)
  and (group_id is null or (private.is_active_member(group_id, sender_id) and private.is_active_member(group_id, recipient_id)))
  and private.accepts_nudge(recipient_id, sender_id)
);

-- The one-per-day limit is unique (sender, recipient, sender_day), but the client chose sender_day
-- and expires_at, so a new "day" was one keystroke away. The server stamps both, and the client can
-- no longer send them at all.
create function private.stamp_nudge() returns trigger
language plpgsql security definer set search_path = public, private as $$
begin
  new.sender_day := private.tendo_today(new.sender_id);
  new.expires_at := private.tendo_day_ends_at(new.recipient_id);
  new.created_at := now();
  return new;
end $$;
create trigger nudges_stamp before insert on nudges for each row execute function private.stamp_nudge();
revoke insert, update, delete on nudges from anon, authenticated;
grant insert (sender_id, recipient_id, group_id, preset) on nudges to authenticated;

-- ── Indexes the access checks lean on ───────────────────────────────────────
create index group_members_user on group_members (user_id) where status = 'active';
create index friendships_user_b on friendships (user_b);
create index friend_requests_to on friend_requests (to_id) where state = 'pending';
create index nudges_recipient on nudges (recipient_id, created_at desc);
