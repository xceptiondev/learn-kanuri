-- Phase 5 acceptance tests: sync tables and account deletion.
-- Runs after rls_tests.sql on the same database (users a and b exist).
\set ON_ERROR_STOP on

create or replace function pg_temp.act_as(uid text, r text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  execute format('set role %I', r);
end $$;

-- S1: a signed-in adult can write and read back their own rows in every sync table
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
do $$ begin
  insert into public.sync_reviews (user_id, entry_id, box, due_day, correct, wrong, last_seen)
    values ('00000000-0000-0000-0000-00000000000a', 'K0001', 2, current_date, 3, 1, now());
  insert into public.sync_saved (user_id, entry_id, deleted, changed_at)
    values ('00000000-0000-0000-0000-00000000000a', 'K0002', false, now());
  insert into public.sync_days (user_id, day, xp)
    values ('00000000-0000-0000-0000-00000000000a', current_date, 40);
  insert into public.sync_stories (user_id, story_id, last_line, finished_at)
    values ('00000000-0000-0000-0000-00000000000a', 'S001', 4, now());
  update public.sync_reviews set box = 3 where entry_id = 'K0001';
  assert (select box from public.sync_reviews) = 3, 'S1a update own row';
  assert (select count(*) from public.sync_saved) = 1, 'S1b read own saved';
  raise notice 'PASS S1 own rows writable in every sync table';
end $$;
reset role;

-- S2: Bob cannot see or change Alice's sync rows, nor write rows in her name
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'authenticated');
do $$ begin
  assert (select count(*) from public.sync_reviews) = 0, 'S2a Bob sees Alice reviews';
  assert (select count(*) from public.sync_days) = 0, 'S2b Bob sees Alice days';
  update public.sync_days set xp = 0;
  begin
    insert into public.sync_saved (user_id, entry_id, changed_at)
      values ('00000000-0000-0000-0000-00000000000a', 'K0009', now());
    raise exception 'S2 FAIL Bob wrote a row for Alice';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS S2 sync rows isolated per user';
end $$;
reset role;
do $$ begin
  assert (select xp from public.sync_days where user_id = '00000000-0000-0000-0000-00000000000a') = 40,
    'S2c Alice day changed by Bob';
end $$;

-- S3: no deletes from the client (removals are kept as deleted = true), anon locked out
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
do $$ begin
  begin delete from public.sync_saved; raise exception 'S3 FAIL client delete allowed';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS S3 client cannot delete sync rows';
end $$;
reset role;
select pg_temp.act_as(null, 'anon');
do $$ begin
  begin perform 1 from public.sync_reviews; raise exception 'S3 FAIL anon read sync_reviews';
  exception when insufficient_privilege then null; end;
  begin perform public.delete_my_account(); raise exception 'S3 FAIL anon called delete_my_account';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS S3b anon has no access to sync or deletion';
end $$;
reset role;

-- S4: bad values are refused
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
do $$ begin
  begin
    insert into public.sync_reviews (user_id, entry_id, box, due_day, last_seen)
      values ('00000000-0000-0000-0000-00000000000a', 'K0003', 9, current_date, now());
    raise exception 'S4 FAIL box 9 accepted';
  exception when check_violation then null; end;
  begin
    insert into public.sync_saved (user_id, entry_id, changed_at)
      values ('00000000-0000-0000-0000-00000000000a', '<script>', now());
    raise exception 'S4 FAIL odd id accepted';
  exception when check_violation then null; end;
  raise notice 'PASS S4 out-of-range values refused';
end $$;
reset role;

-- S5: delete_my_account removes the caller only, with all their data
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'authenticated');
select public.delete_my_account();
reset role;
do $$ begin
  assert not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000a'), 'S5a Alice still exists';
  assert not exists (select 1 from public.sync_reviews where user_id = '00000000-0000-0000-0000-00000000000a'), 'S5b reviews left';
  assert not exists (select 1 from public.sync_lessons where user_id = '00000000-0000-0000-0000-00000000000a'), 'S5c lessons left';
  assert not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'S5d profile left';
  assert exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000b'), 'S5e Bob was deleted too';
  assert exists (select 1 from public.sync_lessons where user_id = '00000000-0000-0000-0000-00000000000b'), 'S5f Bob data deleted';
  raise notice 'PASS S5 delete_my_account removes only the caller and their data';
end $$;
