-- Phase 6b: moderation for the admin website.
--
-- Every staff action goes through a SECURITY DEFINER function that checks the
-- caller's role AND that they signed in with a second factor (authenticator
-- app code: JWT claim aal = 'aal2'), then writes the audit row in the same
-- transaction. A stolen staff password alone can do nothing.

alter table public.moderation_actions drop constraint if exists moderation_actions_action_check;
alter table public.moderation_actions add constraint moderation_actions_action_check check (action in (
  'approve_submission', 'reject_submission', 'hide_clip', 'restore_clip', 'remove_clip', 'dismiss_report',
  'ban_user', 'unban_user', 'grant_role', 'revoke_role', 'publish_entry', 'set_config'
));

-- Moderator or admin, signed in with two factors.
create or replace function public.is_moderator_aal2()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (public.has_role('moderator') or public.has_role('admin'))
     and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2';
$$;
revoke all on function public.is_moderator_aal2() from public, anon;
grant execute on function public.is_moderator_aal2() to authenticated;

create or replace function public.require_moderator()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_moderator_aal2() then
    raise exception 'not authorized (staff role and authenticator code required)' using errcode = 'insufficient_privilege';
  end if;
  return (select auth.uid());
end;
$$;
revoke all on function public.require_moderator() from public, anon, authenticated;

-- Who am I (for the dashboard's sign-in check). Says nothing to non-staff.
create or replace function public.staff_whoami()
returns table (roles text[], aal text)
language sql
stable
security definer
set search_path = ''
as $$
  select array(select r.role::text from public.user_roles r where r.user_id = (select auth.uid()) order by 1),
         coalesce((select auth.jwt()) ->> 'aal', '');
$$;
revoke all on function public.staff_whoami() from public, anon;
grant execute on function public.staff_whoami() to authenticated;

-- Staff may listen to pending recordings (through short-lived signed URLs).
create policy "moderators listen to pending recordings" on storage.objects
  for select to authenticated
  using (bucket_id = 'submissions' and (select public.is_moderator_aal2()));

-- ---------- Review queue ----------------------------------------------
create or replace function public.staff_queue()
returns table (
  id uuid, entry_id text, storage_path text, duration_ms int, size_bytes int, credit_name text,
  contributor_submissions bigint, contributor_rejected bigint, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_moderator();
  return query
    select s.id, s.entry_id, s.storage_path, s.duration_ms, s.size_bytes,
           case when s.credit_opt_in then p.display_name end,
           (select count(*) from public.submissions x where x.user_id = s.user_id),
           (select count(*) from public.submissions x where x.user_id = s.user_id and x.status = 'rejected'),
           s.created_at
      from public.submissions s
      left join public.profiles p on p.id = s.user_id
     where s.status = 'pending'
     order by s.created_at
     limit 200;
end;
$$;
revoke all on function public.staff_queue() from public, anon;
grant execute on function public.staff_queue() to authenticated;

-- Approve or reject (replaces the Phase 0 version: now needs two factors).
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
declare actor uuid := public.require_moderator();
begin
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
  -- Rejected raw files are not kept. Approved ones are cleaned, published and
  -- then deleted by the publish workflow.
  if not p_approve then
    insert into public.storage_cleanup (bucket_id, name)
      select 'submissions', storage_path from public.submissions where id = p_submission_id
    on conflict do nothing;
  end if;
end;
$$;

-- ---------- Reports ----------------------------------------------------
create or replace function public.staff_reports()
returns table (
  clip_id uuid, entry_id text, storage_path text, hidden boolean, credit_name text,
  reasons text[], report_count bigint, first_reported timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_moderator();
  return query
    select c.id, c.entry_id, c.storage_path, c.hidden_pending_review, c.contributor_credit,
           array_agg(distinct r.reason::text), count(*), min(r.created_at)
      from public.reports r
      join public.audio_clips c on c.id = r.clip_id
     where r.status = 'open'
     group by c.id
     order by bool_or(r.reason = 'child_safety') desc, min(r.created_at)
     limit 200;
end;
$$;
revoke all on function public.staff_reports() from public, anon;
grant execute on function public.staff_reports() to authenticated;

-- Decide on a reported clip: 'restore' (reports dismissed), 'hide' (stays
-- hidden, reports actioned) or 'remove' (deleted for good, file queued).
create or replace function public.staff_resolve_clip(p_clip_id uuid, p_decision text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := public.require_moderator();
  path text;
begin
  if p_decision not in ('restore', 'hide', 'remove') then
    raise exception 'unknown decision';
  end if;
  if p_note is not null and char_length(p_note) > 500 then
    raise exception 'note too long';
  end if;
  select storage_path into path from public.audio_clips where id = p_clip_id;
  if path is null then
    raise exception 'clip not found';
  end if;
  update public.reports
     set status = case when p_decision = 'restore' then 'dismissed'::public.report_status else 'actioned'::public.report_status end
   where clip_id = p_clip_id and status = 'open';
  if p_decision = 'restore' then
    update public.audio_clips set hidden_pending_review = false where id = p_clip_id;
  elsif p_decision = 'hide' then
    update public.audio_clips set hidden_pending_review = true where id = p_clip_id;
  else
    insert into public.storage_cleanup (bucket_id, name) values ('audio', path) on conflict do nothing;
    delete from public.audio_clips where id = p_clip_id;
  end if;
  insert into public.moderation_actions (actor_id, action, target_type, target_id, note)
  values (actor, case p_decision when 'restore' then 'restore_clip' when 'hide' then 'hide_clip' else 'remove_clip' end,
          'clip', p_clip_id, p_note);
end;
$$;
revoke all on function public.staff_resolve_clip(uuid, text, text) from public, anon;
grant execute on function public.staff_resolve_clip(uuid, text, text) to authenticated;

-- ---------- Bans (by submission or clip, so staff never handle account ids) --
create or replace function public.staff_ban_contributor(
  p_submission_id uuid default null,
  p_clip_id uuid default null,
  p_ban boolean default true,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := public.require_moderator();
  who uuid;
begin
  if p_submission_id is not null then
    select user_id into who from public.submissions where id = p_submission_id;
  elsif p_clip_id is not null then
    select contributor_id into who from public.audio_clips where id = p_clip_id;
  end if;
  if who is null then
    raise exception 'contributor not found';
  end if;
  if who = actor then
    raise exception 'you cannot ban yourself';
  end if;
  update public.profiles set is_banned = p_ban, updated_at = now() where id = who;
  if p_ban then
    -- A banned person's waiting recordings are rejected and their clips hidden.
    insert into public.storage_cleanup (bucket_id, name)
      select 'submissions', storage_path from public.submissions where user_id = who and status = 'pending'
    on conflict do nothing;
    update public.submissions set status = 'rejected', reviewer_note = 'contributor banned', reviewed_at = now()
     where user_id = who and status = 'pending';
    update public.audio_clips set hidden_pending_review = true where contributor_id = who;
  end if;
  insert into public.moderation_actions (actor_id, action, target_type, target_id, note)
  values (actor, case when p_ban then 'ban_user' else 'unban_user' end, 'user', who, p_note);
end;
$$;
revoke all on function public.staff_ban_contributor(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.staff_ban_contributor(uuid, uuid, boolean, text) to authenticated;

-- ---------- Off switch ---------------------------------------------------
create or replace function public.staff_set_uploads(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare actor uuid := public.require_moderator();
begin
  insert into public.app_config (key, value, updated_at) values ('community_uploads', to_jsonb(p_enabled), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.moderation_actions (actor_id, action, target_type, target_id, note)
  values (actor, 'set_config', 'config', gen_random_uuid(), 'community_uploads = ' || p_enabled::text);
end;
$$;
revoke all on function public.staff_set_uploads(boolean) from public, anon;
grant execute on function public.staff_set_uploads(boolean) to authenticated;

-- ---------- Audit log (read only; nobody can edit or delete it) ------------
create or replace function public.staff_audit_log()
returns table (created_at timestamptz, action text, target_type text, target_id uuid, note text, by_me boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare me uuid := public.require_moderator();
begin
  return query
    select m.created_at, m.action, m.target_type, m.target_id, m.note, m.actor_id = me
      from public.moderation_actions m
     order by m.id desc
     limit 200;
end;
$$;
revoke all on function public.staff_audit_log() from public, anon;
grant execute on function public.staff_audit_log() to authenticated;

-- Reading the audit table directly now also needs two factors.
drop policy if exists "staff read audit log" on public.moderation_actions;
create policy "staff read audit log" on public.moderation_actions
  for select to authenticated using ((select public.is_moderator_aal2()));
