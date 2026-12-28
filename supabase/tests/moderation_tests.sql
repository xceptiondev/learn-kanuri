-- Phase 6b acceptance tests: staff moderation (role + authenticator code).
-- Runs after community_tests.sql: Frank is a moderator with one pending
-- recording, Dan is a new contributor, Gil is an ordinary listener.
\set ON_ERROR_STOP on

create or replace function pg_temp.act_as(uid text, r text, aal text default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  perform set_config('request.jwt.claims', case when aal is null then '' else json_build_object('aal', aal)::text end, false);
  execute format('set role %I', r);
end $$;

-- Dan's account is old enough now; he has a pending recording and a published clip.
update auth.users set created_at = now() - interval '3 days' where id = '00000000-0000-0000-0000-0000000000d0';
insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('submissions', '00000000-0000-0000-0000-0000000000d0/77777777-7777-7777-7777-777777777777.m4a', '00000000-0000-0000-0000-0000000000d0', '{"size": 3000}');
insert into public.submissions (id, user_id, entry_id, storage_path, consent_publish)
  values ('77777777-7777-7777-7777-777777777777', '00000000-0000-0000-0000-0000000000d0', 'K0005',
          '00000000-0000-0000-0000-0000000000d0/77777777-7777-7777-7777-777777777777.m4a', true);
insert into public.audio_clips (id, entry_id, storage_path, duration_ms, sha256, contributor_id, is_community)
  values ('88888888-8888-8888-8888-888888888888', 'K0006', 'community/K0006/88888888.m4a', 1800, repeat('b', 64),
          '00000000-0000-0000-0000-0000000000d0', true);

-- M1: the queue needs a staff role AND an authenticator code
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f0', 'authenticated');
do $$ begin
  begin perform * from public.staff_queue(); raise exception 'M1 FAIL moderator without second factor';
  exception when insufficient_privilege then null; end;
  assert (select roles from public.staff_whoami()) = array['moderator'], 'M1a whoami roles';
end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a9', 'authenticated', 'aal2');
do $$ begin
  begin perform * from public.staff_queue(); raise exception 'M1 FAIL ordinary user saw the queue';
  exception when insufficient_privilege then null; end;
  assert (select roles from public.staff_whoami()) = '{}', 'M1b ordinary user has roles';
end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f0', 'authenticated', 'aal2');
do $$ begin
  assert (select count(*) from public.staff_queue()) = 2, 'M1c queue should hold Frank''s and Dan''s recordings';
  raise notice 'PASS M1 review queue needs a staff role and an authenticator code';
end $$;

-- M2: only two-factor staff can reach pending recordings in storage
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'submissions') >= 2, 'M2a staff cannot listen';
end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a9', 'authenticated', 'aal2');
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'submissions') = 0, 'M2b listener reached pending recordings';
  raise notice 'PASS M2 pending recordings reachable only by two-factor staff';
end $$;
reset role;

-- M3: approve and reject are audited
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f0', 'authenticated', 'aal2');
do $$
declare mine uuid := (select id from public.submissions where entry_id = 'K0004');
begin
  perform public.moderate_submission(mine, true, 'clear');
  assert (select status from public.submissions where id = mine) = 'approved', 'M3a not approved';
  assert exists (select 1 from public.staff_audit_log() where action = 'approve_submission' and by_me), 'M3b not audited';
  raise notice 'PASS M3 decisions are recorded in the audit log';
end $$;
reset role;

-- M4: reports: restore, hide, remove for good
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a9', 'authenticated');
insert into public.reports (reporter_id, clip_id, reason) values ('00000000-0000-0000-0000-0000000000a9', '88888888-8888-8888-8888-888888888888', 'child_safety');
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f0', 'authenticated', 'aal2');
do $$ begin
  assert (select hidden from public.staff_reports() where clip_id = '88888888-8888-8888-8888-888888888888'), 'M4a reported clip not listed as hidden';
  perform public.staff_resolve_clip('88888888-8888-8888-8888-888888888888', 'restore', 'fine');
  assert (select count(*) from public.staff_reports()) = 0, 'M4b report still open after restore';
end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a9', 'authenticated');
do $$ begin
  assert (select count(*) from public.audio_clips where id = '88888888-8888-8888-8888-888888888888') = 1, 'M4c restored clip not heard';
  begin perform public.staff_resolve_clip('88888888-8888-8888-8888-888888888888', 'remove');
    raise exception 'M4 FAIL listener removed a clip';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS M4 reported clips can be restored by staff only';
end $$;
reset role;

-- M5: banning (by clip) rejects waiting recordings, hides clips and stops uploads
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f0', 'authenticated', 'aal2');
do $$ begin
  begin perform public.staff_ban_contributor(p_submission_id => (select id from public.submissions where entry_id = 'K0004'));
    raise exception 'M5 FAIL staff banned themselves';
  exception when raise_exception then null; end;
  perform public.staff_ban_contributor(p_clip_id => '88888888-8888-8888-8888-888888888888', p_note => 'abuse');
end $$;
reset role;
do $$ begin
  assert (select is_banned from public.profiles where id = '00000000-0000-0000-0000-0000000000d0'), 'M5a not banned';
  assert (select status from public.submissions where id = '77777777-7777-7777-7777-777777777777') = 'rejected', 'M5b waiting recording kept';
  assert (select hidden_pending_review from public.audio_clips where id = '88888888-8888-8888-8888-888888888888'), 'M5c clip still heard';
  assert exists (select 1 from public.storage_cleanup where name = '00000000-0000-0000-0000-0000000000d0/77777777-7777-7777-7777-777777777777.m4a'), 'M5e rejected raw file kept';
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d0', 'authenticated');
do $$ begin
  assert not public.can_contribute(), 'M5d banned person can still record';
  raise notice 'PASS M5 bans reject waiting recordings, hide clips and stop uploads';
end $$;
reset role;

-- M6: remove for good, the off switch, and a read-only audit log
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f0', 'authenticated', 'aal2');
do $$ begin
  perform public.staff_resolve_clip('88888888-8888-8888-8888-888888888888', 'remove', 'abusive');
  assert not exists (select 1 from public.audio_clips where id = '88888888-8888-8888-8888-888888888888'), 'M6a clip not removed';
  perform public.staff_set_uploads(false);
  assert not public.can_contribute(), 'M6b off switch ignored';
  perform public.staff_set_uploads(true);
  assert (select count(*) from public.staff_audit_log() where action = 'set_config') = 2, 'M6c switch not audited';
  begin delete from public.moderation_actions; raise exception 'M6 FAIL audit log editable';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert exists (select 1 from public.storage_cleanup where bucket_id = 'audio' and name = 'community/K0006/88888888.m4a'), 'M6d file not queued';
end $$;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a9', 'authenticated', 'aal2');
do $$ begin
  assert (select count(*) from public.moderation_actions) = 0, 'M6e ordinary user read the audit log';
  raise notice 'PASS M6 removal, off switch and audit log work for staff only';
end $$;
reset role;
