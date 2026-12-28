import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { pullAll, type RemoteRows, type SyncRemote, type SyncTable } from './sync';

/** Version of the in-app account notice the person agrees to (see docs/PHASE5_NOTES.md). */
export const ACCOUNT_NOTICE_VERSION = 'account-notice-2026-12';

export const EmailSchema = z.email().max(254);
/** Supabase sends a 6-digit code by default; projects can choose 6 to 10. */
export const CodeSchema = z.string().regex(/^\d{6,10}$/);

const PAGE = 1000;
const TABLE_INFO = new Map<SyncTable, { key: string; columns: string }>([
  ['sync_lessons', { key: 'user_id,lesson_id', columns: 'lesson_id,stars,best_score,completed_at' }],
  ['sync_reviews', { key: 'user_id,entry_id', columns: 'entry_id,box,due_day,correct,wrong,last_seen' }],
  ['sync_saved', { key: 'user_id,entry_id', columns: 'entry_id,deleted,changed_at' }],
  ['sync_days', { key: 'user_id,day', columns: 'day,xp' }],
  ['sync_stories', { key: 'user_id,story_id', columns: 'story_id,last_line,finished_at' }],
]);
function info(table: SyncTable) {
  const i = TABLE_INFO.get(table);
  if (!i) throw new Error('Unknown sync table');
  return i;
}

/** The signed-in person's sync rows. Row-level security limits every call to their own rows. */
export function supabaseRemote(client: SupabaseClient, userId: string): SyncRemote {
  return {
    async pull<T extends SyncTable>(table: T): Promise<RemoteRows[T]> {
      const out: unknown[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await client
          .from(table)
          .select(info(table).columns)
          .eq('user_id', userId)
          .range(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        out.push(...(data ?? []));
        if (!data || data.length < PAGE) break;
      }
      return out as RemoteRows[T];
    },
    async push<T extends SyncTable>(table: T, rows: RemoteRows[T]): Promise<void> {
      if (rows.length === 0) return;
      const withUser = (rows as object[]).map((r) => ({ ...r, user_id: userId }));
      const { error } = await client.from(table).upsert(withUser, { onConflict: info(table).key });
      if (error) throw new Error(error.message);
    },
  };
}

/** Sends a one-time sign-in code by email. New adults get an account; nobody gets a password. */
export async function requestCode(client: SupabaseClient, email: string): Promise<void> {
  const { error } = await client.auth.signInWithOtp({ email: EmailSchema.parse(email.trim().toLowerCase()), options: { shouldCreateUser: true } });
  if (error) throw new Error(error.message);
}

export async function verifyCode(client: SupabaseClient, email: string, code: string): Promise<string> {
  const { data, error } = await client.auth.verifyOtp({
    email: EmailSchema.parse(email.trim().toLowerCase()),
    token: CodeSchema.parse(code.trim()),
    type: 'email',
  });
  if (error || !data.user) throw new Error(error?.message ?? 'Sign-in failed');
  return data.user.id;
}

/**
 * Creates the server profile (adults only: the database refuses a profile
 * without the 18+ confirmation) and records what the person agreed to.
 * No nickname, age or other detail is sent.
 */
export async function setUpAccount(client: SupabaseClient, userId: string): Promise<void> {
  const profile = await client
    .from('profiles')
    .upsert({ id: userId, adult_attested: true }, { onConflict: 'id', ignoreDuplicates: true });
  if (profile.error) throw new Error(profile.error.message);
  const consent = await client.from('consent_records').insert(
    (['terms_of_use', 'privacy_policy'] as const).map((consent) => ({
      user_id: userId,
      consent,
      document_version: ACCOUNT_NOTICE_VERSION,
      granted: true,
    })),
  );
  if (consent.error) throw new Error(consent.error.message);
}

/**
 * Reads the "Log In" link from Supabase's standard sign-in email, used until
 * the project has its own email sender and the email can show a code.
 * Only links to this app's own project are accepted.
 */
export function parseSignInLink(link: string, projectUrl: string): { tokenHash: string; type: 'magiclink' | 'signup' } | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  const project = new URL(projectUrl);
  if (url.protocol !== 'https:' || url.host !== project.host || url.pathname !== '/auth/v1/verify') return null;
  const token = url.searchParams.get('token') ?? '';
  const type = url.searchParams.get('type');
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) return null;
  if (type !== 'magiclink' && type !== 'signup') return null;
  return { tokenHash: token, type };
}

export async function verifyLink(client: SupabaseClient, link: string, projectUrl: string): Promise<string> {
  const parsed = parseSignInLink(link, projectUrl);
  if (!parsed) throw new Error('Not a sign-in link for this app');
  const { data, error } = await client.auth.verifyOtp({ token_hash: parsed.tokenHash, type: parsed.type });
  if (error || !data.user) throw new Error(error?.message ?? 'Sign-in failed');
  return data.user.id;
}

/** Deletes the login and every row tied to it on the server (database cascade). */
export async function deleteAccount(client: SupabaseClient): Promise<void> {
  const { error } = await client.rpc('delete_my_account');
  if (error) throw new Error(error.message);
  await client.auth.signOut({ scope: 'local' });
}

/** Everything the server holds about the signed-in person. */
export async function serverExport(client: SupabaseClient, userId: string) {
  const remote = supabaseRemote(client, userId);
  const rows = await pullAll(remote);
  const profile = await client.from('profiles').select('id,adult_attested,ui_language,created_at').eq('id', userId).maybeSingle();
  const consents = await client.from('consent_records').select('consent,document_version,granted,created_at').eq('user_id', userId);
  const { data: user } = await client.auth.getUser();
  return {
    account: { id: userId, email: user.user?.email ?? null, created_at: user.user?.created_at ?? null },
    profile: profile.data ?? null,
    consents: consents.data ?? [],
    ...rows,
  };
}
