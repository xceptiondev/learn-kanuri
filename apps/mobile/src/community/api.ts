import type { SupabaseClient } from '@supabase/supabase-js';

/** Version of the contributor agreement shown in the app (see docs/PHASE6_NOTES.md). */
export const CONTRIBUTOR_AGREEMENT_VERSION = 'contributor-2026-12';

/** Longest and shortest recording the app sends (the server allows 0.2–15 s). */
export const MAX_RECORDING_MS = 10_000;
export const MIN_RECORDING_MS = 500;

export interface CommunityClip {
  id: string;
  url: string;
  credit: string | null;
  durationMs: number;
}

export type ReportReason = 'wrong_pronunciation' | 'offensive' | 'sexual' | 'child_safety' | 'spam' | 'other';
export const REPORT_REASONS: readonly ReportReason[] = ['wrong_pronunciation', 'offensive', 'sexual', 'child_safety', 'spam', 'other'];

const ENTRY_ID = /^[A-Za-z0-9_-]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CLIP_PATH = /^[A-Za-z0-9/_.-]{1,200}$/;

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

/**
 * Approved community recordings of one entry. The server only returns clips
 * that passed review, are not hidden by reports and are not from someone the
 * listener blocked; it never says who recorded them, only the credit name the
 * contributor chose.
 */
export async function listClips(client: SupabaseClient, entryId: string): Promise<CommunityClip[]> {
  if (!ENTRY_ID.test(entryId)) return [];
  const { data, error } = await client
    .from('audio_clips')
    .select('id,storage_path,contributor_credit,duration_ms')
    .eq('entry_id', entryId)
    .eq('is_community', true)
    .order('created_at', { ascending: true })
    .limit(10);
  fail(error);
  return (data ?? [])
    .filter((r) => UUID.test(String(r.id)) && CLIP_PATH.test(String(r.storage_path)) && !String(r.storage_path).includes('..'))
    .map((r) => ({
      id: String(r.id),
      url: client.storage.from('audio').getPublicUrl(String(r.storage_path)).data.publicUrl,
      credit: typeof r.contributor_credit === 'string' ? r.contributor_credit.slice(0, 40) : null,
      durationMs: Number(r.duration_ms) || 0,
    }));
}

export async function reportClip(client: SupabaseClient, userId: string, clipId: string, reason: ReportReason): Promise<void> {
  const { error } = await client.from('reports').insert({ reporter_id: userId, clip_id: clipId, reason });
  // Reporting the same clip twice is fine: the first report stands.
  if (error && !/duplicate|unique/i.test(error.message)) throw new Error(error.message);
}

export async function blockContributor(client: SupabaseClient, clipId: string): Promise<void> {
  const { error } = await client.rpc('block_clip_contributor', { p_clip_id: clipId });
  fail(error);
}

export async function clearBlocks(client: SupabaseClient): Promise<void> {
  const { error } = await client.rpc('clear_my_blocks');
  fail(error);
}

export interface ContributorStatus {
  /** Uploads switched on by the admins (kill switch). */
  uploadsOn: boolean;
  agreed: boolean;
  isStaff: boolean;
  /** The name the contributor chose to be credited by, if any. */
  creditName: string | null;
}

export async function contributorStatus(client: SupabaseClient, userId: string): Promise<ContributorStatus> {
  const [config, consent, roles, profile] = await Promise.all([
    client.from('app_config').select('value').eq('key', 'community_uploads').maybeSingle(),
    client
      .from('consent_records')
      .select('consent')
      .eq('user_id', userId)
      .eq('consent', 'contributor_agreement')
      .eq('document_version', CONTRIBUTOR_AGREEMENT_VERSION)
      .limit(1),
    client.from('user_roles').select('role').eq('user_id', userId),
    client.from('profiles').select('display_name').eq('id', userId).maybeSingle(),
  ]);
  fail(config.error);
  fail(consent.error);
  fail(roles.error);
  return {
    uploadsOn: config.data?.value === true,
    agreed: (consent.data ?? []).length > 0,
    isStaff: (roles.data ?? []).length > 0,
    creditName: typeof profile.data?.display_name === 'string' ? profile.data.display_name : null,
  };
}

/** Records acceptance of the contributor agreement, and the credit name if the person wants one. */
export async function acceptAgreement(client: SupabaseClient, userId: string, creditName: string | null): Promise<void> {
  const rows: { user_id: string; consent: string; document_version: string; granted: boolean }[] = [
    { user_id: userId, consent: 'contributor_agreement', document_version: CONTRIBUTOR_AGREEMENT_VERSION, granted: true },
  ];
  if (creditName) rows.push({ user_id: userId, consent: 'contributor_credit', document_version: CONTRIBUTOR_AGREEMENT_VERSION, granted: true });
  const { error } = await client.from('consent_records').insert(rows);
  fail(error);
  if (creditName) {
    const name = creditName.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 40 || /[<>]/.test(name)) throw new Error('Credit name must be 2 to 40 characters');
    const update = await client.from('profiles').update({ display_name: name, updated_at: new Date().toISOString() }).eq('id', userId);
    fail(update.error);
  }
}

/**
 * Sends one recording: the file goes to the person's own private folder, then
 * the server checks it and files it for review. Nothing is public until a
 * reviewer approves it and it has been cleaned.
 */
export async function sendRecording(
  client: SupabaseClient,
  args: { userId: string; entryId: string; bytes: ArrayBuffer; durationMs: number; credit: boolean; newId: () => string },
): Promise<string> {
  const { userId, entryId, bytes, durationMs, credit, newId } = args;
  if (!UUID.test(userId) || !ENTRY_ID.test(entryId)) throw new Error('Bad recording details');
  if (durationMs < MIN_RECORDING_MS || durationMs > MAX_RECORDING_MS + 500) throw new Error('Recording too short or too long');
  if (bytes.byteLength < 100 || bytes.byteLength > 1_048_576) throw new Error('Recording file too small or too large');
  const path = `${userId}/${newId().toLowerCase()}.m4a`;
  const upload = await client.storage.from('submissions').upload(path, bytes, { contentType: 'audio/mp4', upsert: false });
  fail(upload.error);
  const { data, error } = await client.rpc('submit_recording', {
    p_entry_id: entryId,
    p_path: path,
    p_duration_ms: Math.round(durationMs),
    p_credit: credit,
  });
  fail(error);
  return String(data);
}
