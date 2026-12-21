-- =====================================================================
-- Learn Kanuri — initial schema (Phase 0 DESIGN DRAFT, not yet applied)
-- Principles: RLS on every table, deny by default, least privilege,
-- privileged actions only through SECURITY DEFINER functions with an
-- empty search_path, append-only audit and consent logs.
-- Under-18 users never have accounts, so every row tied to a user here
-- belongs to an adult who self-attested 18+ at sign-up.
-- =====================================================================

-- ---------- Types ----------------------------------------------------
create type public.app_role as enum ('admin', 'moderator', 'linguist');
create type public.content_status as enum ('draft', 'in_review', 'approved', 'published', 'archived');
create type public.submission_status as enum ('pending', 'approved', 'rejected', 'withdrawn');
create type public.report_reason as enum ('wrong_pronunciation', 'offensive', 'sexual', 'child_safety', 'spam', 'other');
create type public.report_status as enum ('open', 'actioned', 'dismissed');
create type public.consent_type as enum ('terms_of_use', 'privacy_policy', 'contributor_agreement', 'research_reuse', 'analytics', 'contributor_credit');
create type public.entry_kind as enum ('word', 'phrase', 'proverb', 'story_segment');

-- ---------- Lock down default privileges ----------------------------
-- Supabase grants table access to anon/authenticated by default; we
-- revoke and grant explicitly per table so nothing is exposed by accident.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

-- ---------- Profiles (adults only) ----------------------------------
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  display_name     text check (display_name is null or char_length(display_name) between 2 and 40),
  adult_attested   boolean not null default false,
  ui_language      text not null default 'en' check (ui_language in ('en', 'ha', 'kr')),
  is_banned        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint profiles_adult_required check (adult_attested = true)
);

-- Roles live in their own table that only admins (via functions) can change.
create table public.user_roles (
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.app_role not null,
  granted_by uuid references auth.users (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- Role check used by policies. SECURITY DEFINER so it can read user_roles
-- without exposing that table; empty search_path prevents hijacking.
create or replace function public.has_role(check_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = check_role
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid())
  );
$$;

-- ---------- Content (public read when published) ---------------------
create table public.units (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  title_en    text not null,
  title_ha    text,
  sort_order  int  not null default 0,
  status      public.content_status not null default 'draft',
  updated_at  timestamptz not null default now()
);

create table public.lessons (
  id          uuid primary key default gen_random_uuid(),
  unit_id     uuid not null references public.units (id) on delete cascade,
  slug        text not null unique,
  title_en    text not null,
  title_ha    text,
  audience    text[] not null default array['kids','teen','newcomer','reader'],
  sort_order  int  not null default 0,
  status      public.content_status not null default 'draft',
  updated_at  timestamptz not null default now()
);

create table public.exercises (
  id          uuid primary key default gen_random_uuid(),
  lesson_id   uuid not null references public.lessons (id) on delete cascade,
  type        text not null check (type in ('listen_choose','picture_match','word_order','fill_blank','type_word','speak_compare')),
  payload     jsonb not null,
  sort_order  int  not null default 0,
  status      public.content_status not null default 'draft'
);

-- One table for words, phrases, proverbs and story segments keeps search
-- and moderation uniform. Kanuri fields may hold "[KANURI: ...]" placeholders.
create table public.entries (
  id               uuid primary key default gen_random_uuid(),
  kind             public.entry_kind not null,
  kanuri           text not null,
  kanuri_ajami     text,
  english          text not null,
  hausa            text,
  literal_meaning  text,
  part_of_speech   text,
  category         text,
  orthography      text not null default 'standard',
  dialect          text,
  example_kanuri   text,
  example_english  text,
  source           text not null,
  licence          text not null,
  is_placeholder   boolean generated always as (kanuri like '[KANURI:%') stored,
  status           public.content_status not null default 'draft',
  reviewed_by      uuid references auth.users (id),
  reviewed_at      timestamptz,
  updated_at       timestamptz not null default now()
);

create table public.stories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  title_en    text not null,
  title_kr    text not null,
  source      text not null,
  licence     text not null,
  status      public.content_status not null default 'draft',
  updated_at  timestamptz not null default now()
);

create table public.story_segments (
  story_id    uuid not null references public.stories (id) on delete cascade,
  entry_id    uuid not null references public.entries (id) on delete cascade,
  position    int  not null,
  primary key (story_id, position)
);

-- Published audio. contributor_credit is copied at approval time ONLY if the
-- contributor opted in, so public reads never join to profiles.
create table public.audio_clips (
  id                  uuid primary key default gen_random_uuid(),
  entry_id            uuid not null references public.entries (id) on delete cascade,
  storage_path        text not null unique,
  speed               text not null default 'normal' check (speed in ('normal','slow')),
  duration_ms         int  not null check (duration_ms between 200 and 15000),
  sha256              text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  contributor_id      uuid references auth.users (id) on delete set null,
  contributor_credit  text,
  is_community        boolean not null default false,
  hidden_pending_review boolean not null default false,
  status              public.content_status not null default 'published',
  created_at          timestamptz not null default now()
);

-- Remote config / kill switches (public read, admin write via dashboard).
create table public.app_config (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

-- Content pack manifest for offline sync with checksum verification.
create table public.content_packs (
  id          uuid primary key default gen_random_uuid(),
  version     int  not null unique,
  storage_path text not null,
  sha256      text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  size_bytes  bigint not null check (size_bytes > 0),
  min_app_version text not null,
  published_at timestamptz not null default now()
);

-- ---------- Per-user data (adults only, own rows) --------------------
create table public.user_progress (
  user_id      uuid not null references auth.users (id) on delete cascade,
  lesson_id    uuid not null references public.lessons (id) on delete cascade,
  xp           int  not null default 0 check (xp >= 0 and xp <= 100000),
  best_score   int  check (best_score between 0 and 100),
  completed_at timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table public.srs_items (
  user_id      uuid not null references auth.users (id) on delete cascade,
  entry_id     uuid not null references public.entries (id) on delete cascade,
  due_at       timestamptz not null,
  interval_days numeric(6,2) not null default 1 check (interval_days >= 0),
  ease         numeric(4,2) not null default 2.5 check (ease between 1.3 and 3.5),
  updated_at   timestamptz not null default now(),
  primary key (user_id, entry_id)
);

create table public.favorites (
  user_id    uuid not null references auth.users (id) on delete cascade,
  entry_id   uuid not null references public.entries (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, entry_id)
);

-- Append-only consent log (NDPA accountability).
create table public.consent_records (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users (id) on delete cascade,
  consent       public.consent_type not null,
  document_version text not null,
  granted       boolean not null,
  created_at    timestamptz not null default now()
);

-- ---------- Community audio ------------------------------------------
-- Clients never upload directly: an Edge Function issues a signed upload URL
-- to a server-generated random path in the PRIVATE 'submissions' bucket.
create table public.submissions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  entry_id        uuid not null references public.entries (id) on delete cascade,
  storage_path    text not null unique,
  size_bytes      int  check (size_bytes between 1 and 2097152),
  duration_ms     int  check (duration_ms between 200 and 15000),
  status          public.submission_status not null default 'pending',
  consent_publish boolean not null,
  consent_research boolean not null default false,
  credit_opt_in   boolean not null default false,
  reviewer_note   text check (reviewer_note is null or char_length(reviewer_note) <= 500),
  created_at      timestamptz not null default now(),
  reviewed_at     timestamptz,
  constraint submissions_publish_consent check (consent_publish = true)
);

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  clip_id     uuid not null references public.audio_clips (id) on delete cascade,
  reason      public.report_reason not null,
  details     text check (details is null or char_length(details) <= 500),
  status      public.report_status not null default 'open',
  created_at  timestamptz not null default now(),
  unique (reporter_id, clip_id)
);

create table public.blocks (
  blocker_id  uuid not null references auth.users (id) on delete cascade,
  blocked_id  uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- Append-only moderation audit log. Written only by SECURITY DEFINER functions.
create table public.moderation_actions (
  id          bigint generated always as identity primary key,
  actor_id    uuid not null references auth.users (id),
  action      text not null check (action in ('approve_submission','reject_submission','hide_clip','restore_clip','ban_user','unban_user','grant_role','revoke_role','publish_entry')),
  target_type text not null,
  target_id   uuid not null,
  note        text check (note is null or char_length(note) <= 500),
  created_at  timestamptz not null default now()
);

-- ---------- Enable and FORCE RLS on every table ----------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','user_roles','units','lessons','exercises','entries','stories',
    'story_segments','audio_clips','app_config','content_packs','user_progress',
    'srs_items','favorites','consent_records','submissions','reports','blocks',
    'moderation_actions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- ---------- Grants (RLS still decides which rows) ---------------------
grant select on public.units, public.lessons, public.exercises, public.entries,
  public.stories, public.story_segments, public.audio_clips, public.app_config,
  public.content_packs to anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.user_progress, public.srs_items, public.favorites to authenticated;
grant select, insert on public.consent_records to authenticated;
grant select on public.submissions to authenticated;          -- inserts via Edge Function only
grant select, insert on public.reports to authenticated;
grant select, insert, delete on public.blocks to authenticated;
-- user_roles and moderation_actions: SELECT only, and the policies below limit
-- rows to staff (and a user's own roles). No client can insert/update/delete them;
-- writes happen only inside SECURITY DEFINER functions.
grant select on public.user_roles, public.moderation_actions to authenticated;

-- ---------- Policies: public content ---------------------------------
create policy "published units readable" on public.units
  for select to anon, authenticated using (status = 'published' or (select public.is_staff()));
create policy "published lessons readable" on public.lessons
  for select to anon, authenticated using (status = 'published' or (select public.is_staff()));
create policy "published exercises readable" on public.exercises
  for select to anon, authenticated using (status = 'published' or (select public.is_staff()));
create policy "published entries readable" on public.entries
  for select to anon, authenticated using (status = 'published' or (select public.is_staff()));
create policy "published stories readable" on public.stories
  for select to anon, authenticated using (status = 'published' or (select public.is_staff()));
create policy "story segments of published stories" on public.story_segments
  for select to anon, authenticated using (
    exists (select 1 from public.stories s where s.id = story_id and (s.status = 'published' or (select public.is_staff())))
  );
create policy "visible clips readable" on public.audio_clips
  for select to anon, authenticated using (
    (status = 'published' and hidden_pending_review = false) or (select public.is_staff())
  );
create policy "config readable" on public.app_config
  for select to anon, authenticated using (true);
create policy "packs readable" on public.content_packs
  for select to anon, authenticated using (true);
-- No insert/update/delete policies on content: writes happen only through the
-- admin dashboard's Edge Functions using the secret key (bypasses RLS) after
-- verifying the caller's role and MFA level server-side.

-- ---------- Policies: own rows ----------------------------------------
create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "create own profile" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()) and is_banned = false);
create policy "update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
-- Users must not be able to unban themselves: column-level grant excludes is_banned.
revoke update on public.profiles from authenticated;
grant update (display_name, ui_language, updated_at) on public.profiles to authenticated;

create policy "own progress" on public.user_progress
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "own srs" on public.srs_items
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "own favorites" on public.favorites
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "read own consents" on public.consent_records
  for select to authenticated using (user_id = (select auth.uid()));
create policy "append own consents" on public.consent_records
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "read own submissions" on public.submissions
  for select to authenticated using (user_id = (select auth.uid()) or (select public.has_role('moderator')) or (select public.has_role('admin')));

create policy "read own reports" on public.reports
  for select to authenticated using (reporter_id = (select auth.uid()) or (select public.has_role('moderator')) or (select public.has_role('admin')));
create policy "file report" on public.reports
  for insert to authenticated with check (reporter_id = (select auth.uid()) and status = 'open');

create policy "own blocks" on public.blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
create policy "add block" on public.blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "remove block" on public.blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

create policy "staff read roles" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()) or (select public.has_role('admin')));
create policy "staff read audit log" on public.moderation_actions
  for select to authenticated using ((select public.has_role('admin')) or (select public.has_role('moderator')));

-- ---------- Abuse limits (triggers) ------------------------------------
-- Max 20 submissions per user per 24h; account must be at least 24h old.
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
  if account_age < interval '24 hours' then
    raise exception 'account too new to submit audio';
  end if;
  select count(*) into recent from public.submissions s
    where s.user_id = new.user_id and s.created_at > now() - interval '24 hours';
  if recent >= 20 then
    raise exception 'daily submission limit reached';
  end if;
  return new;
end $$;

create trigger submissions_limits
  before insert on public.submissions
  for each row execute function public.enforce_submission_limits();

-- Max 30 reports per user per 24h; auto-hide a clip once 3 distinct users report it.
create or replace function public.handle_new_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare recent int; distinct_reports int;
begin
  select count(*) into recent from public.reports r
    where r.reporter_id = new.reporter_id and r.created_at > now() - interval '24 hours';
  if recent >= 30 then
    raise exception 'report limit reached';
  end if;
  select count(distinct r.reporter_id) + 1 into distinct_reports
    from public.reports r where r.clip_id = new.clip_id and r.status = 'open';
  if distinct_reports >= 3 or new.reason = 'child_safety' then
    update public.audio_clips set hidden_pending_review = true where id = new.clip_id;
  end if;
  return new;
end $$;

create trigger reports_handle_new
  before insert on public.reports
  for each row execute function public.handle_new_report();

-- ---------- Privileged action: moderate a submission ------------------
-- Called from the admin dashboard. Checks role inside the function and
-- writes the audit row in the same transaction.
create or replace function public.moderate_submission(
  p_submission_id uuid,
  p_approve boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare actor uuid := (select auth.uid());
begin
  if not (public.has_role('moderator') or public.has_role('admin')) then
    raise exception 'not authorized';
  end if;
  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'note too long';
  end if;
  update public.submissions
     set status = case when p_approve then 'approved'::public.submission_status else 'rejected'::public.submission_status end,
         reviewer_note = p_note,
         reviewed_at = now()
   where id = p_submission_id and status = 'pending';
  if not found then
    raise exception 'submission not found or already reviewed';
  end if;
  insert into public.moderation_actions (actor_id, action, target_type, target_id, note)
  values (actor, case when p_approve then 'approve_submission' else 'reject_submission' end,
          'submission', p_submission_id, p_note);
  -- Copying the re-encoded file to the public bucket and creating the
  -- audio_clips row is done by the 'publish-clip' Edge Function afterwards.
end $$;

revoke all on function public.moderate_submission(uuid, boolean, text) from public, anon;
grant execute on function public.moderate_submission(uuid, boolean, text) to authenticated;
grant execute on function public.has_role(public.app_role), public.is_staff() to anon, authenticated;

-- ---------- Storage buckets -------------------------------------------
-- 'submissions' is PRIVATE with NO client policies: only Edge Functions
-- (secret key) can write or read it, via signed URLs.
-- 'audio' is public-read for approved, re-encoded clips.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('submissions', 'submissions', false, 2097152, array['audio/mp4','audio/aac','audio/m4a','audio/webm','audio/ogg']),
  ('audio', 'audio', true, 2097152, array['audio/mp4','audio/aac']),
  ('packs', 'packs', true, 104857600, array['application/zip','application/octet-stream'])
on conflict (id) do nothing;
