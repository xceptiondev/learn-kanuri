-- Phase 6: community recordings, matched to on-device content.
--
-- Adults with an account record a word in the app. The raw file goes to the
-- PRIVATE 'submissions' bucket under their own folder; submit_recording()
-- then checks it and files a pending submission. Nobody but staff ever hears
-- a raw upload. Approved clips are cleaned (re-encoded, metadata removed) by a
-- GitHub workflow with the secret key, copied to the public 'audio' bucket and
-- listed in audio_clips. The Phase 0 tables pointed at server-side entries by
-- uuid; they held no data, so entry ids become the app's own text ids.

-- ---------- Entry ids follow the app's content packs -----------------
alter table public.submissions drop constraint if exists submissions_entry_id_fkey;
alter table public.submissions alter column entry_id type text using entry_id::text;
alter table public.submissions add constraint submissions_entry_id_format check (entry_id ~ '^[A-Za-z0-9_-]{1,64}$');

alter table public.audio_clips drop constraint if exists audio_clips_entry_id_fkey;
alter table public.audio_clips alter column entry_id type text using entry_id::text;
alter table public.audio_clips add constraint audio_clips_entry_id_format check (entry_id ~ '^[A-Za-z0-9_-]{1,64}$');
alter table public.audio_clips alter column status set default 'published';
alter table public.audio_clips add column if not exists submission_id uuid unique references public.submissions (id) on delete set null;
create index if not exists audio_clips_entry_idx on public.audio_clips (entry_id) where status = 'published';

alter table public.submissions add column if not exists published_at timestamptz;

-- Raw uploads: small AAC/M4A files only (10 s of speech is well under 200 KB).
update storage.buckets
   set file_size_limit = 1048576,
       allowed_mime_types = array['audio/mp4', 'audio/m4a', 'audio/aac', 'audio/x-m4a']
 where id = 'submissions';

-- Kill switch, read by the app and enforced here. Admins flip it in the dashboard.
insert into public.app_config (key, value) values ('community_uploads', 'true'::jsonb)
on conflict (key) do nothing;

-- ---------- Who may upload --------------------------------------------
-- Adult account, not banned, contributor agreement accepted, switch on,
-- account older than 24 h (staff exempt, so they can test), and fewer than
-- 25 raw uploads in the last 24 h. Used by the storage policy and by
-- submit_recording(), so the rules live in one place.
create or replace function public.can_contribute()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  ok boolean;
begin
  if me is null then
    return false;
  end if;
  select coalesce((select (value)::text = 'true' from public.app_config where key = 'community_uploads'), false)
     and exists (select 1 from public.profiles p where p.id = me and p.adult_attested and not p.is_banned)
     and exists (select 1 from public.consent_records c where c.user_id = me and c.consent = 'contributor_agreement' and c.granted)
     and (public.is_staff() or exists (select 1 from auth.users u where u.id = me and u.created_at < now() - interval '24 hours'))
     and (select count(*) from storage.objects o
           where o.bucket_id = 'submissions' and o.owner_id = me::text and o.created_at > now() - interval '24 hours') < 25
    into ok;
  return coalesce(ok, false);
end;
$$;
revoke all on function public.can_contribute() from public, anon;
grant execute on function public.can_contribute() to authenticated;

-- A contributor may add (never read back, replace or delete) files in their
-- own folder: submissions/<their user id>/<random id>.m4a
create policy "contributors upload own recordings" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.m4a$'
    and (select public.can_contribute())
  );

-- ---------- File a recording ------------------------------------------
create or replace function public.submit_recording(
  p_entry_id text,
  p_path text,
  p_duration_ms int,
  p_credit boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  obj_size bigint;
  new_id uuid;
begin
  if me is null or not public.can_contribute() then
    raise exception 'recording not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_entry_id !~ '^[A-Za-z0-9_-]{1,64}$' or p_path !~ ('^' || me::text || '/[0-9a-f-]{36}\.m4a$') then
    raise exception 'bad recording details' using errcode = 'check_violation';
  end if;
  select (o.metadata ->> 'size')::bigint into obj_size
    from storage.objects o
   where o.bucket_id = 'submissions' and o.name = p_path and o.owner_id = me::text;
  if not found then
    raise exception 'recording file not found' using errcode = 'no_data_found';
  end if;
  insert into public.submissions (user_id, entry_id, storage_path, size_bytes, duration_ms, consent_publish, credit_opt_in)
  values (me, p_entry_id, p_path, obj_size, p_duration_ms, true, coalesce(p_credit, false))
  returning id into new_id;   -- limits trigger: banned, account age, 20 a day
  return new_id;
end;
$$;
revoke all on function public.submit_recording(text, text, int, boolean) from public, anon;
grant execute on function public.submit_recording(text, text, int, boolean) to authenticated;

-- Staff are exempt from the account-age rule in the submission trigger too.
create or replace function public.enforce_submission_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare recent int; account_age interval; banned boolean;
begin
  select now() - u.created_at into account_age from auth.users u where u.id = new.user_id;
  select coalesce(p.is_banned, true) into banned from public.profiles p where p.id = new.user_id;
  if banned is distinct from false then
    raise exception 'submission not allowed';
  end if;
  if account_age < interval '24 hours' and not exists (select 1 from public.user_roles r where r.user_id = new.user_id) then
    raise exception 'account too new to submit audio';
  end if;
  select count(*) into recent from public.submissions s
    where s.user_id = new.user_id and s.created_at > now() - interval '24 hours';
  if recent >= 20 then
    raise exception 'daily submission limit reached';
  end if;
  return new;
end $$;

-- ---------- Listening: hide who recorded a clip -----------------------
-- Listeners see the clip and the credit name the contributor chose (if any),
-- never their account id. Clips from people the listener blocked are hidden.
revoke select on public.audio_clips from anon, authenticated;
grant select (id, entry_id, storage_path, speed, duration_ms, contributor_credit, is_community, created_at)
  on public.audio_clips to anon, authenticated;

-- Security definer so anonymous listeners (who have no access to blocks) can
-- still read clips; it only ever looks at the caller's own blocks.
create or replace function public.is_blocked_by_me(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user is not null and (select auth.uid()) is not null and exists (
    select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = p_user
  );
$$;
revoke all on function public.is_blocked_by_me(uuid) from public;
grant execute on function public.is_blocked_by_me(uuid) to anon, authenticated;

drop policy if exists "visible clips readable" on public.audio_clips;
create policy "visible clips readable" on public.audio_clips
  for select to anon, authenticated using (
    (select public.is_staff())
    or (
      status = 'published' and hidden_pending_review = false
      and not public.is_blocked_by_me(contributor_id)
    )
  );

-- Block the person behind a clip without ever learning who they are.
create or replace function public.block_clip_contributor(p_clip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  them uuid;
begin
  if me is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;
  select contributor_id into them from public.audio_clips where id = p_clip_id;
  if them is null or them = me then
    return;  -- app's own recordings, or yourself: nothing to block
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, them) on conflict do nothing;
end;
$$;
revoke all on function public.block_clip_contributor(uuid) from public, anon;
grant execute on function public.block_clip_contributor(uuid) to authenticated;

-- Undo all of your blocks (the app shows a count, not identities).
create or replace function public.clear_my_blocks()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.blocks where blocker_id = (select auth.uid());
$$;
revoke all on function public.clear_my_blocks() from public, anon;
grant execute on function public.clear_my_blocks() to authenticated;

-- Contributors can see their own submissions' status (already allowed) but
-- not reviewers' internal notes.
revoke select on public.submissions from authenticated;
grant select (id, user_id, entry_id, status, duration_ms, credit_opt_in, created_at, reviewed_at, published_at)
  on public.submissions to authenticated;

-- Account deletion also removes the person's recordings. Storage keeps files
-- apart from rows, so the files are listed here and deleted by the approval
-- workflow, which holds the secret key.
create table if not exists public.storage_cleanup (
  bucket_id  text not null,
  name       text not null,
  queued_at  timestamptz not null default now(),
  primary key (bucket_id, name)
);
alter table public.storage_cleanup enable row level security;
alter table public.storage_cleanup force row level security;
revoke all on public.storage_cleanup from anon, authenticated;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;
  insert into public.storage_cleanup (bucket_id, name)
    select o.bucket_id, o.name from storage.objects o
     where o.bucket_id = 'submissions' and o.owner_id = me::text
  on conflict do nothing;
  -- A voice is personal data: the person's published clips go too.
  insert into public.storage_cleanup (bucket_id, name)
    select 'audio', c.storage_path from public.audio_clips c where c.contributor_id = me
  on conflict do nothing;
  delete from public.audio_clips where contributor_id = me;
  delete from auth.users where id = me;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
