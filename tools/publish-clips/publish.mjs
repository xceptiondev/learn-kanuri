// Publishes approved community recordings and deletes files that should go.
// Run by .github/workflows/publish-clips.yml with the project's SECRET key,
// which never leaves GitHub's secret store.
//
// 1. Approved, unpublished submissions: download the raw file, check it with
//    ffprobe, re-encode it (no metadata), upload to the public 'audio' bucket,
//    list it in audio_clips, mark it published, delete the raw file.
//    Files that fail the check are rejected automatically.
// 2. storage_cleanup: delete queued files (rejected uploads, removed clips,
//    deleted accounts' recordings), then the queue rows.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createClient } from '@supabase/supabase-js';

import { checkProbe, clean, creditFor, isRawPath, probe, publicPath, sha256File } from './lib.mjs';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw new Error('SUPABASE_URL missing or odd');
if (!key || !key.startsWith('sb_secret_')) throw new Error('SUPABASE_SECRET_KEY missing (must be a secret key, sb_secret_...)');

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

async function rejectAutomatically(id, path, reason) {
  must(
    await sb.from('submissions').update({ status: 'rejected', reviewer_note: `automatic check: ${reason}`, reviewed_at: new Date().toISOString() }).eq('id', id),
    'reject',
  );
  if (isRawPath(path)) await sb.from('storage_cleanup').upsert({ bucket_id: 'submissions', name: path });
}

async function publishApproved() {
  const rows = must(
    await sb.from('submissions').select('id,user_id,entry_id,storage_path,credit_opt_in').eq('status', 'approved').is('published_at', null).limit(50),
    'list approved',
  );
  let published = 0;
  let rejected = 0;
  for (const s of rows) {
    const dir = await mkdtemp(join(tmpdir(), 'clip-'));
    try {
      if (!isRawPath(s.storage_path)) {
        await rejectAutomatically(s.id, null, 'odd file name');
        rejected += 1;
        continue;
      }
      const raw = await sb.storage.from('submissions').download(s.storage_path);
      if (raw.error || !raw.data) {
        await rejectAutomatically(s.id, null, 'file missing');
        rejected += 1;
        continue;
      }
      const input = join(dir, 'in.bin');
      const output = join(dir, 'out.m4a');
      await writeFile(input, Buffer.from(await raw.data.arrayBuffer()));
      let check;
      try {
        check = checkProbe(await probe(input));
        if (check.ok) await clean(input, output);
        if (check.ok) check = checkProbe(await probe(output));
      } catch {
        check = { ok: false, reason: 'could not be decoded' };
      }
      if (!check.ok) {
        await rejectAutomatically(s.id, s.storage_path, check.reason);
        rejected += 1;
        continue;
      }
      const profile = must(await sb.from('profiles').select('display_name').eq('id', s.user_id).maybeSingle(), 'profile');
      const dest = publicPath(s.entry_id, s.id);
      must(
        await sb.storage.from('audio').upload(dest, await readFile(output), { contentType: 'audio/mp4', upsert: true, cacheControl: '31536000' }),
        'upload',
      );
      must(
        await sb.from('audio_clips').upsert(
          {
            entry_id: s.entry_id,
            storage_path: dest,
            duration_ms: check.durationMs,
            sha256: await sha256File(output),
            contributor_id: s.user_id,
            contributor_credit: creditFor(s.credit_opt_in, profile?.display_name),
            is_community: true,
            status: 'published',
            submission_id: s.id,
          },
          { onConflict: 'submission_id' },
        ),
        'list clip',
      );
      must(await sb.from('submissions').update({ published_at: new Date().toISOString() }).eq('id', s.id), 'mark published');
      await sb.storage.from('submissions').remove([s.storage_path]); // the cleaned copy is all we keep
      published += 1;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  return { published, rejected };
}

async function cleanUp() {
  const rows = must(await sb.from('storage_cleanup').select('bucket_id,name').limit(500), 'list cleanup');
  let removed = 0;
  for (const bucket of ['submissions', 'audio']) {
    const names = rows.filter((r) => r.bucket_id === bucket).map((r) => r.name);
    for (let i = 0; i < names.length; i += 100) {
      const batch = names.slice(i, i + 100);
      must(await sb.storage.from(bucket).remove(batch), `remove from ${bucket}`);
      must(await sb.from('storage_cleanup').delete().eq('bucket_id', bucket).in('name', batch), 'clear queue');
      removed += batch.length;
    }
  }
  return removed;
}

const result = await publishApproved();
const removed = await cleanUp();
// Counts only: no names, ids or paths in the public workflow log.
console.log(`published ${result.published}, rejected automatically ${result.rejected}, files deleted ${removed}`);
