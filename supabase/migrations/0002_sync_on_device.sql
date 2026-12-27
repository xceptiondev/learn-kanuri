-- Phase 5: sync for adult accounts, matched to on-device content.
--
-- Content now ships inside the app (content packs) with text ids such as
-- 'K0001' (entries), 'greetings-1' (lessons) and 'S001' (stories). The Phase 0
-- per-user tables referenced server-side content by uuid; they held no data
-- yet, so they are replaced here. Only adults (18+) can have an account; the
-- progress of child and teen learners never leaves the phone.

drop table if exists public.user_progress;
drop table if exists public.srs_items;
drop table if exists public.favorites;

-- Lesson results: best stars and score per lesson.
create table public.sync_lessons (
  user_id      uuid not null references auth.users (id) on delete cascade,
  lesson_id    text not null check (lesson_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  stars        smallint not null check (stars between 0 and 3),
  best_score   smallint not null check (best_score between 0 and 1000),
  completed_at timestamptz not null,
  updated_at   timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- Spaced review (Leitner boxes), one row per word.
create table public.sync_reviews (
  user_id    uuid not null references auth.users (id) on delete cascade,
  entry_id   text not null check (entry_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  box        smallint not null check (box between 0 and 6),
  due_day    date not null,
  correct    integer not null default 0 check (correct between 0 and 1000000),
  wrong      integer not null default 0 check (wrong between 0 and 1000000),
  last_seen  timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, entry_id)
);

-- Saved words. A removal is kept as deleted = true so it reaches other phones.
create table public.sync_saved (
  user_id    uuid not null references auth.users (id) on delete cascade,
  entry_id   text not null check (entry_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  deleted    boolean not null default false,
  changed_at timestamptz not null,
  primary key (user_id, entry_id)
);

-- XP per learning day (for streaks and levels).
create table public.sync_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  xp      integer not null check (xp between 0 and 100000),
  primary key (user_id, day)
);

-- Story reading progress.
create table public.sync_stories (
  user_id     uuid not null references auth.users (id) on delete cascade,
  story_id    text not null check (story_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  last_line   smallint not null check (last_line between 1 and 1000),
  finished_at timestamptz,
  updated_at  timestamptz not null default now(),
  primary key (user_id, story_id)
);

-- Abuse limit: a generous cap on rows per user and table, so one account
-- cannot fill the database.
create or replace function public.enforce_sync_row_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n bigint;
begin
  execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into n using new.user_id;
  if n >= 20000 then
    raise exception 'sync limit reached' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_sync_row_cap() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['sync_lessons', 'sync_reviews', 'sync_saved', 'sync_days', 'sync_stories'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create trigger %I before insert on public.%I for each row execute function public.enforce_sync_row_cap()', t || '_cap', t);
  end loop;
end $$;

-- Account deletion from inside the app (Google Play requirement): deletes the
-- caller's login; every table above cascades. Only ever acts on the caller.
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
  delete from auth.users where id = me;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
