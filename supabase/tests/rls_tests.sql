-- RLS acceptance tests (Phase 0). Each block must pass; any failure aborts.
-- To be ported to pgTAP + `supabase test db` in Phase 5.
\set ON_ERROR_STOP on

-- ---------- Fixtures (as superuser) ----------
insert into auth.users (id, email, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@example.com', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.com',   now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000000c', 'mod@example.com',   now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000000d', 'newbie@example.com', now());
insert into public.profiles (id, display_name, adult_attested) values
  ('00000000-0000-0000-0000-00000000000a', 'Alice', true),
  ('00000000-0000-0000-0000-00000000000b', 'Bob', true),
  ('00000000-0000-0000-0000-00000000000c', 'Mod', true),
  ('00000000-0000-0000-0000-00000000000d', 'Newbie', true);
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000c', 'moderator');
insert into public.units (id, slug, title_en, status) values
  ('10000000-0000-0000-0000-000000000001', 'greetings', 'Greetings', 'published'),
  ('10000000-0000-0000-0000-000000000002', 'draft-unit', 'Draft', 'draft');
insert into public.lessons (id, unit_id, slug, title_en, status) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'hello', 'Hello', 'published');
insert into public.entries (id, kind, kanuri, english, source, licence, status) values
  ('30000000-0000-0000-0000-000000000001', 'word', '[KANURI: hello]', 'hello', 'placeholder', 'n/a', 'published'),
  ('30000000-0000-0000-0000-000000000002', 'word', '[KANURI: draft]', 'draft', 'placeholder', 'n/a', 'draft');
insert into public.audio_clips (id, entry_id, storage_path, duration_ms, sha256, contributor_id, is_community) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'audio/x.m4a', 1200, repeat('a',64), '00000000-0000-0000-0000-00000000000b', true);
insert into public.sync_lessons (user_id, lesson_id, stars, best_score, completed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'greetings-1', 1, 50, now()),
  ('00000000-0000-0000-0000-00000000000b', 'greetings-1', 2, 70, now());
insert into public.submissions (id, user_id, entry_id, storage_path, consent_publish) values
  ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001', 'submissions/r1', true);

create or replace function pg_temp.act_as(uid text, r text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  execute format('set role %I', r);
end $$;

-- T1: anonymous visitor sees only published content
select pg_temp.act_as(null, 'anon');
do $$ begin
  assert (select count(*) from public.units) = 1, 'T1a anon should see 1 published unit';
  assert (select count(*) from public.entries) = 1, 'T1b anon should not see draft entries';
  raise notice 'PASS T1 anon sees only published content';
end $$;
reset role;

-- T2: anon cannot read any per-user data
select pg_temp.act_as(null, 'anon');
do $$ begin
  begin perform 1 from public.sync_lessons; raise exception 'T2 FAIL anon read sync_lessons';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.profiles; raise exception 'T2 FAIL anon read profiles';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS T2 anon has no access to user data';
end $$;
reset role;

-- T3: Alice sees only her own progress, cannot write Bob's
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
do $$ begin
  assert (select count(*) from public.sync_lessons) = 1, 'T3a Alice should see only her row';
  assert (select best_score from public.sync_lessons) = 50, 'T3b wrong row visible';
  update public.sync_lessons set best_score = 999 where user_id = '00000000-0000-0000-0000-00000000000b';
  begin
    insert into public.sync_lessons (user_id, lesson_id, stars, best_score, completed_at)
      values ('00000000-0000-0000-0000-00000000000b', 'greetings-2', 1, 1, now());
    raise exception 'T3 FAIL Alice inserted a row for Bob';
  exception when insufficient_privilege or unique_violation then null; end;
  raise notice 'PASS T3 users isolated to their own progress';
end $$;
reset role;
do $$ begin
  assert (select best_score from public.sync_lessons where user_id = '00000000-0000-0000-0000-00000000000b') = 70,
    'T3c Bob''s row was modified by Alice';
end $$;

-- T4: users cannot unban themselves or edit roles
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
do $$ begin
  begin update public.profiles set is_banned = false; raise exception 'T4 FAIL is_banned writable';
  exception when insufficient_privilege then null; end;
  begin insert into public.user_roles values ('00000000-0000-0000-0000-00000000000a', 'admin', null, now());
    raise exception 'T4 FAIL user granted themselves admin';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from public.user_roles) = 0, 'T4 user can see other people''s roles';
  raise notice 'PASS T4 no privilege escalation via profiles or roles';
end $$;
reset role;

-- T5: normal user cannot moderate; moderator can, and it is audited
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
do $$ begin
  begin perform public.moderate_submission('50000000-0000-0000-0000-000000000001', true);
    raise exception 'T5 FAIL normal user moderated a submission';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.moderation_actions) = 0, 'T5 user can read audit log';
  raise notice 'PASS T5a normal user blocked from moderation';
end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'authenticated');
select set_config('request.jwt.claims', '{"aal": "aal2"}', false);
select public.moderate_submission('50000000-0000-0000-0000-000000000001', true, 'clear audio');
do $$ begin
  assert (select count(*) from public.moderation_actions where action = 'approve_submission') = 1, 'T5b audit row missing';
  raise notice 'PASS T5b moderator action approved and audited';
end $$;
select set_config('request.jwt.claims', '', false);
reset role;

-- T6: clients cannot insert submissions directly (Edge Function only)
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
do $$ begin
  begin
    insert into public.submissions (user_id, entry_id, storage_path, consent_publish)
      values ('00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-000000000001', 'evil/path', true);
    raise exception 'T6 FAIL client inserted a submission';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS T6 direct uploads blocked';
end $$;
reset role;

-- T7: new accounts (<24h) are rejected by the submission limit trigger
do $$ begin
  begin
    insert into public.submissions (user_id, entry_id, storage_path, consent_publish)
      values ('00000000-0000-0000-0000-00000000000d', '30000000-0000-0000-0000-000000000001', 'submissions/n1', true);
    raise exception 'T7 FAIL new account could submit';
  exception when raise_exception then
    if sqlerrm not like 'account too new%' then raise; end if;
  end;
  raise notice 'PASS T7 account-age limit enforced';
end $$;

-- T8: a child_safety report hides the clip immediately for everyone
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
insert into public.reports (reporter_id, clip_id, reason)
  values ('00000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000001', 'child_safety');
reset role;
select pg_temp.act_as(null, 'anon');
do $$ begin
  assert (select count(*) from public.audio_clips) = 0, 'T8 reported clip still visible';
  raise notice 'PASS T8 child-safety report hides clip';
end $$;
reset role;

-- T9: users cannot file reports or blocks on behalf of someone else
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
do $$ begin
  begin insert into public.blocks values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a', now());
    raise exception 'T9 FAIL forged block';
  exception when insufficient_privilege then null; end;
  begin insert into public.reports (reporter_id, clip_id, reason)
    values ('00000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-000000000001', 'spam');
    raise exception 'T9 FAIL forged report';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS T9 no forged reports or blocks';
end $$;
reset role;

-- T10: every public table has RLS enabled AND forced
do $$ declare missing text; begin
  select string_agg(relname, ', ') into missing from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity);
  assert missing is null, 'T10 tables without forced RLS: ' || coalesce(missing, '');
  raise notice 'PASS T10 RLS enabled and forced on every public table';
end $$;
