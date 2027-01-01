-- The publish workflow (tools/publish-clips) signs in with the project's
-- secret key, i.e. the service_role. This project was created with
-- "Grant API access to new tables automatically" turned OFF, so no role,
-- service_role included, gets table access unless a migration grants it.
-- Grant exactly what the publisher does, nothing more.

grant select (id, user_id, entry_id, storage_path, credit_opt_in, status, published_at),
      update (status, reviewer_note, reviewed_at, published_at)
  on public.submissions to service_role;

grant select, insert, update on public.audio_clips to service_role;

grant select (id, display_name) on public.profiles to service_role;

grant select, insert, update, delete on public.storage_cleanup to service_role;
