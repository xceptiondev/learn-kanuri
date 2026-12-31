// Pure helpers for the publish workflow (tested in tests/lib.test.mjs).
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);

export const MIN_MS = 200;
export const MAX_MS = 15000;
const ENTRY_ID = /^[A-Za-z0-9_-]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const RAW_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.m4a$/;

/** Where a cleaned clip is published in the public 'audio' bucket. */
export function publicPath(entryId, submissionId) {
  if (!ENTRY_ID.test(entryId) || !UUID.test(submissionId)) throw new Error('bad ids');
  return `community/${entryId}/${submissionId}.m4a`;
}

export function isRawPath(p) {
  return typeof p === 'string' && RAW_PATH.test(p);
}

/**
 * Decides from ffprobe's JSON whether a file is a single, short audio
 * recording. Anything else (video, images, several streams, wrong length,
 * undecodable) is refused.
 */
export function checkProbe(probe) {
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const audio = streams.filter((s) => s.codec_type === 'audio');
  if (streams.length !== 1 || audio.length !== 1) return { ok: false, reason: 'not a single audio stream' };
  const seconds = Number(probe?.format?.duration ?? audio[0].duration);
  if (!Number.isFinite(seconds)) return { ok: false, reason: 'unknown length' };
  const ms = Math.round(seconds * 1000);
  if (ms < MIN_MS || ms > MAX_MS) return { ok: false, reason: `length ${ms} ms out of range` };
  return { ok: true, durationMs: ms };
}

export async function probe(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], {
    timeout: 30_000,
    maxBuffer: 1 << 20,
  });
  return JSON.parse(stdout);
}

/**
 * Re-encodes to a fresh mono AAC file and drops every bit of metadata,
 * chapters and non-audio data, so nothing but the sound reaches listeners.
 */
export async function clean(input, output) {
  await run(
    'ffmpeg',
    [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
      '-i', input,
      '-map', '0:a:0', '-map_metadata', '-1', '-map_chapters', '-1', '-vn', '-sn', '-dn',
      '-t', String(MAX_MS / 1000),
      '-ac', '1', '-ar', '44100', '-c:a', 'aac', '-b:a', '64k',
      '-fflags', '+bitexact', '-flags:a', '+bitexact', '-movflags', '+faststart',
      '-f', 'mp4', output,
    ],
    { timeout: 60_000 },
  );
}

export async function sha256File(file) {
  return createHash('sha256').update(await readFile(file)).digest('hex');
}

/** Credit name copied to the clip only if the contributor opted in. */
export function creditFor(optIn, displayName) {
  if (!optIn || typeof displayName !== 'string') return null;
  const name = displayName.trim().replace(/\s+/g, ' ');
  return name.length >= 2 && name.length <= 40 && !/[<>]/.test(name) ? name : null;
}
