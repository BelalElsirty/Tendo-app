-- Behavioural checks for the PRD rules enforced in the database.
-- Run against a scratch database after the migrations (see docs/build-plan.md).
\set ON_ERROR_STOP 1
begin;

-- Signing up creates the profile, privacy settings and notification preferences (on_signup trigger).
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', '{"name": "Ari"}'), ('00000000-0000-0000-0000-00000000000b', '{"name": "Bo"}');
update profiles set username = 'ari' where id = '00000000-0000-0000-0000-00000000000a';
update profiles set username = 'bo_k' where id = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from profiles) = 2 and (select count(*) from notification_prefs) = 2, 'signup rows';
  assert (select display_name from profiles where id = '00000000-0000-0000-0000-00000000000a') = 'Ari', 'name from signup';
end $$;

-- Privacy-first defaults (PRD §24).
do $$ begin
  assert (select score_visibility = 'only_me' and names_visibility = 'private' and not streak_visible and nudges_from = 'friends'
          from privacy_settings where user_id = '00000000-0000-0000-0000-00000000000a'), 'privacy defaults';
end $$;

-- Free users: at most two active groups (PRD §27).
insert into groups (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'One'), ('10000000-0000-0000-0000-000000000002', 'Two'), ('10000000-0000-0000-0000-000000000003', 'Three');
insert into group_members (group_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'owner'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'owner');
do $$ begin
  begin
    insert into group_members (group_id, user_id) values ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a');
    raise exception 'third group should be refused';
  exception when raise_exception then
    if sqlerrm <> 'free_group_limit' then raise; end if;
  end;
end $$;
-- Pro lifts the limit.
insert into entitlements (user_id, pro) values ('00000000-0000-0000-0000-00000000000a', true);
insert into group_members (group_id, user_id) values ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a');

-- Recovery: two per quarter (PRD §30).
insert into days (user_id, date, timezone, recovery) values
  ('00000000-0000-0000-0000-00000000000a', '2026-10-01', 'UTC', true),
  ('00000000-0000-0000-0000-00000000000a', '2026-10-02', 'UTC', true);
do $$ begin
  begin
    insert into days (user_id, date, timezone, recovery) values ('00000000-0000-0000-0000-00000000000a', '2026-10-03', 'UTC', true);
    raise exception 'third recovery should be refused';
  exception when raise_exception then
    if sqlerrm <> 'recovery_allowance_used' then raise; end if;
  end;
end $$;

-- Tracking type locks after the first record (PRD §12).
insert into commitments (id, user_id, name, category, track, created_on, first_record_on) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Make bed', 'Chores', 'simple', '2026-10-01', '2026-10-01');
do $$ begin
  begin
    update commitments set track = 'amount', target = 2 where id = '20000000-0000-0000-0000-000000000001';
    raise exception 'track change should be refused';
  exception when raise_exception then
    if sqlerrm <> 'track_locked' then raise; end if;
  end;
end $$;

-- Username cooldown (PRD §20).
update profiles set username = 'ari_two' where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  begin
    update profiles set username = 'ari_three' where id = '00000000-0000-0000-0000-00000000000a';
    raise exception 'second change should be refused';
  exception when raise_exception then
    if sqlerrm <> 'username_cooldown' then raise; end if;
  end;
end $$;

-- RLS: Bo cannot see Ari's commitments, days or mood.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from commitments) = 0, 'commitments leaked';
  assert (select count(*) from days) = 0, 'days leaked';
  assert (select count(*) from groups) = 0, 'groups leaked to non-member';
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from commitments) = 1, 'owner sees own commitment';
  assert (select count(*) from groups) = 3, 'member sees own groups';
end $$;

-- ── Attacks closed by 20261218000000_security_hardening.sql ─────────────────
-- Each block tries the exploit and expects a refusal, then checks the legitimate action still works.
-- Refusals by a column grant or by an RLS check both raise insufficient_privilege (42501).
reset role;
-- Refusals must come from a grant or a policy, not from something incidental like a missing schema
-- privilege, which shares the same SQLSTATE and would let a broken test pass.
create function pg_temp.refused(msg text) returns void language plpgsql as $$
begin
  if msg not like 'permission denied for table %' and msg not like 'permission denied for view %'
     and msg not like 'new row violates row-level security policy%' then
    raise exception 'refused for the wrong reason: %', msg;
  end if;
end $$;
insert into friend_requests (id, from_id, to_id) values
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
insert into shared_commitments (id, group_id, name, pattern, start_date) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Run', '{"kind":"daily"}', '2026-01-01');
insert into shared_participants (shared_id, user_id, accepted_at) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', now());
set local role authenticated;

-- Helpers are out of the API's reach.
do $$ begin
  assert to_regprocedure('public.is_blocked_between(uuid,uuid)') is null, 'is_blocked_between still in public';
  assert to_regprocedure('public.are_friends(uuid,uuid)') is null, 'are_friends still in public';
  assert to_regprocedure('public.has_pro(uuid)') is null, 'has_pro still in public';
end $$;

-- A member can mute, but not promote themselves.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  begin
    update group_members set role = 'admin' where group_id = '10000000-0000-0000-0000-000000000003' and user_id = auth.uid();
    raise exception 'member self-promotion should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
  update group_members set muted = true where group_id = '10000000-0000-0000-0000-000000000003' and user_id = auth.uid();
  assert (select muted from group_members where group_id = '10000000-0000-0000-0000-000000000003' and user_id = auth.uid()), 'mute should work';
end $$;

-- The sender can't redirect or accept their own request.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  begin
    update friend_requests set to_id = '00000000-0000-0000-0000-00000000000b' where id = '30000000-0000-0000-0000-000000000001';
    raise exception 'redirecting a request should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
  begin
    update friend_requests set state = 'accepted' where id = '30000000-0000-0000-0000-000000000001';
    raise exception 'sender accepting their own request should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
  begin
    perform respond_friend_request('30000000-0000-0000-0000-000000000001', true);
    raise exception 'sender answering their own request should be refused';
  exception when raise_exception then
    if sqlerrm <> 'request_not_found' then raise; end if;
  end;
end $$;
-- The recipient accepts: request and friendship change together.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  perform respond_friend_request('30000000-0000-0000-0000-000000000001', true);
  assert (select state from friend_requests where id = '30000000-0000-0000-0000-000000000001') = 'accepted', 'request accepted';
  assert (select count(*) from friendships) = 1, 'friendship created on accept';
end $$;

-- Scores are the server's. Users keep mood and check-in, and can't delete days.
do $$ begin
  begin
    update days set score = 100, success = true where date = '2026-10-01';
    raise exception 'writing a score should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
  begin
    insert into days (user_id, date, timezone, status, score) values (auth.uid(), '2026-11-01', 'UTC', 'scored', 100);
    raise exception 'inserting a scored day should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
  begin
    delete from days where date = '2026-10-01';
    raise exception 'deleting a day should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
  update days set mood = 'Good' where date = '2026-10-01';
  assert (select mood from days where date = '2026-10-01') = 'Good', 'mood stays editable';
end $$;

-- Recovery: only through take_recovery_day(), only for today, idempotent.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$
declare d date;
begin
  begin
    insert into days (user_id, date, timezone, recovery) values (auth.uid(), '2026-10-05', 'UTC', true);
    raise exception 'back-dated recovery should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
  d := take_recovery_day();
  assert d = (now() at time zone 'UTC')::date, 'recovery lands on the user''s Tendo day';
  assert take_recovery_day() = d, 'asking twice is harmless';
  assert (select recovery from days where date = d), 'recovery recorded';
end $$;

-- Shared check-ins: accepted participants who are members, within dates, not in the future.
do $$ begin
  begin
    insert into shared_entries (shared_id, user_id, date, state)
      values ('40000000-0000-0000-0000-000000000001', auth.uid(), (now() at time zone 'UTC')::date, 'done');
    raise exception 'non-member check-in should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  insert into shared_entries (shared_id, user_id, date, state)
    values ('40000000-0000-0000-0000-000000000001', auth.uid(), (now() at time zone 'UTC')::date, 'done');
  begin
    insert into shared_entries (shared_id, user_id, date, state)
      values ('40000000-0000-0000-0000-000000000001', auth.uid(), (now() at time zone 'UTC')::date + 2, 'done');
    raise exception 'future check-in should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
end $$;

-- Nudges now work between friends, the server picks the day, and the daily limit holds.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  insert into nudges (sender_id, recipient_id, preset)
    values (auth.uid(), '00000000-0000-0000-0000-00000000000a', 'Checking in.');
  assert (select sender_day from nudges) = (now() at time zone 'UTC')::date, 'server stamps the sender''s day';
  begin
    insert into nudges (sender_id, recipient_id, preset)
      values (auth.uid(), '00000000-0000-0000-0000-00000000000a', 'Checking in.');
    raise exception 'second nudge in a day should be refused';
  exception when unique_violation then null;
  end;
  begin
    insert into nudges (sender_id, recipient_id, preset, sender_day, expires_at)
      values (auth.uid(), '00000000-0000-0000-0000-00000000000a', 'Checking in.', '2020-01-01', now());
    raise exception 'choosing sender_day should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
end $$;

-- Profile cards: nothing without a session.
set local request.jwt.claim.sub = '';
do $$ begin
  assert (select count(*) from profile_cards) = 0, 'profile cards leak without a session';
end $$;
set local role anon;
do $$ begin
  begin
    perform 1 from profile_cards;
    raise exception 'anon should not read profile cards';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
end $$;

-- ── Accounts (20261218000100_accounts.sql) ──────────────────────────────────
reset role;
set local role authenticated;

-- Profile bookkeeping is server-only: rewinding the rename date would skip the cooldown.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  begin
    update profiles set username_changed_at = '1970-01-01' where id = auth.uid();
    raise exception 'rewinding the rename date should be refused';
  exception when insufficient_privilege then perform pg_temp.refused(sqlerrm);
  end;
  update profiles set tone = 'Gentle' where id = auth.uid();
  assert (select tone from profiles where id = auth.uid()) = 'Gentle', 'settings stay editable';
end $$;

-- References can't reach into someone else's commitments.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  insert into days (user_id, date, timezone) values (auth.uid(), '2026-11-02', 'UTC');
  begin
    insert into day_entries (user_id, date, commitment_id) values (auth.uid(), '2026-11-02', '20000000-0000-0000-0000-000000000001');
    raise exception 'entry on another user''s commitment should be refused';
  exception when foreign_key_violation then null;
  end;
  begin
    update days set priority_id = '20000000-0000-0000-0000-000000000001' where date = '2026-11-02';
    raise exception 'priority on another user''s commitment should be refused';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Deleting an account: hidden at once, purged after 7 days, kept in group history as a tombstone.
do $$ begin
  perform request_account_deletion();
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert not exists (select 1 from profile_cards where username = 'bo_k'), 'deactivated user hidden at once';
end $$;
reset role;
do $$ begin
  assert private.purge_due_accounts() = 0, 'nothing purged before 7 days';
  update profiles set deactivated_at = now() - interval '8 days' where id = '00000000-0000-0000-0000-00000000000b';
  assert private.purge_due_accounts() = 1, 'purged after 7 days';
  assert private.purge_due_accounts() = 0, 'purged once';
  assert (select display_name = 'Former member' and username is null and purged_at is not null
          from profiles where id = '00000000-0000-0000-0000-00000000000b'), 'tombstone';
  assert not exists (select 1 from days where user_id = '00000000-0000-0000-0000-00000000000b'), 'personal data purged';
  assert not exists (select 1 from friendships), 'friendships purged';
  assert not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000b'), 'purge deletes the login (email)';
  assert exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000a'), 'other logins kept';
  assert exists (select 1 from profiles where id = '00000000-0000-0000-0000-00000000000b'), 'tombstone outlives the login';
end $$;

rollback;
\echo ALL_RULES_OK
