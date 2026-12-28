-- Phase 6 acceptance tests: community recordings.
\set ON_ERROR_STOP on

create or replace function pg_temp.act_as(uid text, r text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  execute format('set role %I', r);
end $$;

-- Eve: account 3 days old. Dan: brand new. Frank: brand new, moderator. Gil: listener.
insert into auth.users (id, email, created_at) values
  ('00000000-0000-0000-0000-0000000000e0', 'eve@example.com', now() - interval '3 days'),
  ('00000000-0000-0000-0000-0000000000d0', 'dan@example.com', now()),
  ('00000000-0000-0000-0000-0000000000f0', 'frank@example.com', now()),
  ('00000000-0000-0000-0000-0000000000a9', 'gil@example.com', now() - interval '3 days');
insert into public.profiles (id, adult_attested) values
  ('00000000-0000-0000-0000-0000000000e0', true), ('00000000-0000-0000-0000-0000000000d0', true),
  ('00000000-0000-0000-0000-0000000000f0', true), ('00000000-0000-0000-0000-0000000000a9', true);
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000f0', 'moderator');

-- C1: no recording before accepting the contributor agreement
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e0', 'authenticated');
do $$ begin
  assert not public.can_contribute(), 'C1a allowed without agreement';
  begin
    insert into storage.objects (bucket_id, name, owner_id, metadata)
      values ('submissions', '00000000-0000-0000-0000-0000000000e0/11111111-1111-1111-1111-111111111111.m4a',
              '00000000-0000-0000-0000-0000000000e0', '{"size": 40000}');
    raise exception 'C1 FAIL upload without agreement';
  exception when insufficient_privilege then null; end;
  insert into public.consent_records (user_id, consent, document_version, granted)
    values ('00000000-0000-0000-0000-0000000000e0', 'contributor_agreement', 'contributor-2026-12', true);
  assert public.can_contribute(), 'C1b agreement not recognised';
  raise notice 'PASS C1 contributor agreement required before recording';
end $$;

-- C2: upload into your own folder only, then file it; reviewers' notes stay private
do $$
declare sub uuid;
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
    values ('submissions', '00000000-0000-0000-0000-0000000000e0/11111111-1111-1111-1111-111111111111.m4a',
            '00000000-0000-0000-0000-0000000000e0', '{"size": 40000}');
  begin
    insert into storage.objects (bucket_id, name, owner_id)
      values ('submissions', '00000000-0000-0000-0000-0000000000d0/22222222-2222-2222-2222-222222222222.m4a', '00000000-0000-0000-0000-0000000000e0');
    raise exception 'C2 FAIL wrote into another person''s folder';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name, owner_id)
      values ('submissions', '00000000-0000-0000-0000-0000000000e0/evil.html', '00000000-0000-0000-0000-0000000000e0');
    raise exception 'C2 FAIL odd file name accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name, owner_id)
      values ('audio', '00000000-0000-0000-0000-0000000000e0/33333333-3333-3333-3333-333333333333.m4a', '00000000-0000-0000-0000-0000000000e0');
    raise exception 'C2 FAIL wrote into the public bucket';
  exception when insufficient_privilege then null; end;
  sub := public.submit_recording('K0001', '00000000-0000-0000-0000-0000000000e0/11111111-1111-1111-1111-111111111111.m4a', 2400, true);
  assert (select status from public.submissions where id = sub) = 'pending', 'C2a not pending';
  begin
    perform reviewer_note from public.submissions;
    raise exception 'C2 FAIL contributor can read reviewer notes';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS C2 uploads go only to your own folder, then become pending submissions';
end $$;

-- C3: files that don't exist or belong to someone else can't be filed
do $$ begin
  begin
    perform public.submit_recording('K0002', '00000000-0000-0000-0000-0000000000e0/44444444-4444-4444-4444-444444444444.m4a', 2000);
    raise exception 'C3 FAIL filed a missing file';
  exception when no_data_found then null; end;
  begin
    perform public.submit_recording('K0002', '00000000-0000-0000-0000-0000000000d0/11111111-1111-1111-1111-111111111111.m4a', 2000);
    raise exception 'C3 FAIL filed another person''s file';
  exception when check_violation then null; end;
  begin
    insert into public.submissions (user_id, entry_id, storage_path, consent_publish)
      values ('00000000-0000-0000-0000-0000000000e0', 'K0003', 'x', true);
    raise exception 'C3 FAIL direct insert into submissions';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS C3 only your own uploaded files can be filed';
end $$;
reset role;
do $$ begin
  assert (select size_bytes from public.submissions where entry_id = 'K0001') = 40000, 'C2b size not taken from storage';
end $$;

-- C4: new accounts wait 24 h (staff exempt, for testing)
insert into public.consent_records (user_id, consent, document_version, granted) values
  ('00000000-0000-0000-0000-0000000000d0', 'contributor_agreement', 'contributor-2026-12', true),
  ('00000000-0000-0000-0000-0000000000f0', 'contributor_agreement', 'contributor-2026-12', true);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000d0', 'authenticated');
do $$ begin
  assert not public.can_contribute(), 'C4a brand-new account may record';
end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000f0', 'authenticated');
do $$ begin
  assert public.can_contribute(), 'C4b staff blocked by account age';
  insert into storage.objects (bucket_id, name, owner_id, metadata)
    values ('submissions', '00000000-0000-0000-0000-0000000000f0/55555555-5555-5555-5555-555555555555.m4a', '00000000-0000-0000-0000-0000000000f0', '{"size": 1000}');
  perform public.submit_recording('K0004', '00000000-0000-0000-0000-0000000000f0/55555555-5555-5555-5555-555555555555.m4a', 1500);
  raise notice 'PASS C4 new accounts wait a day; staff can test straight away';
end $$;
reset role;

-- C5: the off switch and the daily upload cap
update public.app_config set value = 'false'::jsonb where key = 'community_uploads';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e0', 'authenticated');
do $$ begin assert not public.can_contribute(), 'C5a switch off ignored'; end $$;
reset role;
update public.app_config set value = 'true'::jsonb where key = 'community_uploads';
insert into storage.objects (bucket_id, name, owner_id)
  select 'submissions', '00000000-0000-0000-0000-0000000000e0/' || gen_random_uuid() || '.m4a', '00000000-0000-0000-0000-0000000000e0'
    from generate_series(1, 24);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e0', 'authenticated');
do $$ begin
  assert not public.can_contribute(), 'C5b more than 25 uploads a day';
  raise notice 'PASS C5 off switch and daily upload cap enforced';
end $$;
reset role;

-- C6: listening shows the clip, never who recorded it; blocks and reports hide it
insert into public.audio_clips (id, entry_id, storage_path, duration_ms, sha256, contributor_id, contributor_credit, is_community)
values ('66666666-6666-6666-6666-666666666666', 'K0001', 'community/K0001/66666666.m4a', 2400, repeat('a', 64),
        '00000000-0000-0000-0000-0000000000e0', 'Eve', true);
select pg_temp.act_as(null, 'anon');
do $$ begin
  assert (select contributor_credit from public.audio_clips where entry_id = 'K0001') = 'Eve', 'C6a anon cannot hear clip';
  begin
    perform contributor_id from public.audio_clips;
    raise exception 'C6 FAIL contributor account id visible';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a9', 'authenticated');
do $$ begin
  perform public.block_clip_contributor('66666666-6666-6666-6666-666666666666');
  assert (select count(*) from public.audio_clips where entry_id = 'K0001') = 0, 'C6b blocked contributor still heard';
  assert (select count(*) from public.blocks) = 1, 'C6c block not recorded';
  perform public.clear_my_blocks();
  assert (select count(*) from public.audio_clips where entry_id = 'K0001') = 1, 'C6d unblock failed';
  insert into public.reports (reporter_id, clip_id, reason)
    values ('00000000-0000-0000-0000-0000000000a9', '66666666-6666-6666-6666-666666666666', 'child_safety');
  assert (select count(*) from public.audio_clips where entry_id = 'K0001') = 0, 'C6e child-safety report did not hide clip';
  raise notice 'PASS C6 listeners never see who recorded; block and report hide clips';
end $$;
reset role;

-- C7: deleting an account removes that person's recordings and queues the files
select pg_temp.act_as('00000000-0000-0000-0000-0000000000e0', 'authenticated');
select public.delete_my_account();
reset role;
do $$ begin
  assert not exists (select 1 from public.audio_clips where id = '66666666-6666-6666-6666-666666666666'), 'C7a clip kept';
  assert not exists (select 1 from public.submissions where user_id = '00000000-0000-0000-0000-0000000000e0'), 'C7b submissions kept';
  assert (select count(*) from public.storage_cleanup where bucket_id = 'submissions') = 25, 'C7c raw files not queued';
  assert exists (select 1 from public.storage_cleanup where bucket_id = 'audio' and name = 'community/K0001/66666666.m4a'), 'C7d public file not queued';
  assert exists (select 1 from public.submissions where user_id = '00000000-0000-0000-0000-0000000000f0'), 'C7e someone else''s submission removed';
  raise notice 'PASS C7 account deletion removes the person''s recordings';
end $$;
