-- Phase 7: staff can see and remove any published clip (not only reported
-- ones), and a staff member's account can be deleted without breaking the
-- audit log (their past entries stay, with the actor left blank).

alter table public.moderation_actions alter column actor_id drop not null;
alter table public.moderation_actions drop constraint if exists moderation_actions_actor_id_fkey;
alter table public.moderation_actions add constraint moderation_actions_actor_id_fkey
  foreign key (actor_id) references auth.users (id) on delete set null;

alter table public.user_roles drop constraint if exists user_roles_granted_by_fkey;
alter table public.user_roles add constraint user_roles_granted_by_fkey
  foreign key (granted_by) references auth.users (id) on delete set null;

alter table public.entries drop constraint if exists entries_reviewed_by_fkey;
alter table public.entries add constraint entries_reviewed_by_fkey
  foreign key (reviewed_by) references auth.users (id) on delete set null;

-- Newest published clips, optionally for one word. Staff only, two factors.
create or replace function public.staff_published_clips(p_entry_id text default null)
returns table (clip_id uuid, entry_id text, storage_path text, hidden boolean, credit_name text, duration_ms int, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_moderator();
  if p_entry_id is not null and p_entry_id !~ '^[A-Za-z0-9_-]{1,64}$' then
    raise exception 'bad word id';
  end if;
  return query
    select c.id, c.entry_id, c.storage_path, c.hidden_pending_review, c.contributor_credit, c.duration_ms, c.created_at
      from public.audio_clips c
     where c.is_community and c.status = 'published' and (p_entry_id is null or c.entry_id = p_entry_id)
     order by c.created_at desc
     limit 200;
end;
$$;
revoke all on function public.staff_published_clips(text) from public, anon;
grant execute on function public.staff_published_clips(text) to authenticated;
