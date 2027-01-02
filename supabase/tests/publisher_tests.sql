-- The publish workflow's database steps, run as service_role (secret key).
\set ON_ERROR_STOP on

insert into auth.users (id, email, created_at) values ('00000000-0000-0000-0000-0000000000b7', 'pub@example.com', now() - interval '3 days');
insert into public.profiles (id, adult_attested, display_name) values ('00000000-0000-0000-0000-0000000000b7', true, 'Aisha');
insert into public.submissions (id, user_id, entry_id, storage_path, consent_publish, credit_opt_in, status)
values ('99999999-9999-4999-8999-999999999999', '00000000-0000-0000-0000-0000000000b7', 'K0009',
        '00000000-0000-0000-0000-0000000000b7/99999999-9999-4999-8999-999999999999.m4a', true, true, 'approved');

set role service_role;
do $$
declare s record;
begin
  select id, user_id, entry_id, storage_path, credit_opt_in into s
    from public.submissions where status = 'approved' and published_at is null and entry_id = 'K0009';
  assert s.id is not null, 'P1a publisher cannot list approved recordings';
  assert (select display_name from public.profiles where id = s.user_id) = 'Aisha', 'P1b credit name unreadable';
  insert into public.audio_clips (entry_id, storage_path, duration_ms, sha256, contributor_id, contributor_credit, is_community, status, submission_id)
  values (s.entry_id, 'community/K0009/99999999-9999-4999-8999-999999999999.m4a', 2000, repeat('c', 64), s.user_id, 'Aisha', true, 'published', s.id)
  on conflict (submission_id) do update set storage_path = excluded.storage_path;
  update public.submissions set published_at = now() where id = s.id;
  insert into public.storage_cleanup (bucket_id, name) values ('submissions', 'x/y.m4a') on conflict do nothing;
  perform 1 from public.storage_cleanup;
  delete from public.storage_cleanup where name = 'x/y.m4a';
  begin
    perform reviewer_note from public.submissions limit 1;
    raise exception 'P1 FAIL publisher can read reviewer notes';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS P1 publisher (secret key) can do its job and no more';
end $$;
reset role;

-- P2: staff list published clips and remove one with no report; deleting a
-- staff account keeps their audit entries (actor left blank).
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f0', false);
select set_config('request.jwt.claims', '{"aal": "aal2"}', false);
set role authenticated;
do $$ begin
  assert (select count(*) from public.staff_published_clips('K0009')) = 1, 'P2a published clip not listed';
  perform public.staff_resolve_clip((select clip_id from public.staff_published_clips('K0009')), 'remove', 'test clip');
  assert (select count(*) from public.staff_published_clips('K0009')) = 0, 'P2b clip not removed';
end $$;
reset role;
select set_config('request.jwt.claims', '', false);
set role authenticated;
do $$ begin
  begin perform * from public.staff_published_clips(); raise exception 'P2 FAIL listed without second factor';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
declare n bigint := (select count(*) from public.moderation_actions where actor_id = '00000000-0000-0000-0000-0000000000f0');
begin
  assert n > 0, 'P2c no staff entries to keep';
  delete from auth.users where id = '00000000-0000-0000-0000-0000000000f0';
  assert (select count(*) from public.moderation_actions where actor_id is null) >= n, 'P2d audit entries lost';
  raise notice 'PASS P2 staff manage published clips; staff accounts can be deleted, audit log kept';
end $$;
