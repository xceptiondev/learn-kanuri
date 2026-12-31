import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { checkProbe, clean, creditFor, isRawPath, probe, publicPath } from '../lib.mjs';

test('public paths only from safe ids', () => {
  assert.equal(publicPath('K0001', '0f0e0d0c-0b0a-4908-8706-050403020100'), 'community/K0001/0f0e0d0c-0b0a-4908-8706-050403020100.m4a');
  assert.throws(() => publicPath('../x', '0f0e0d0c-0b0a-4908-8706-050403020100'));
  assert.throws(() => publicPath('K0001', 'not-a-uuid'));
  assert.equal(isRawPath('0f0e0d0c-0b0a-4908-8706-050403020100/0f0e0d0c-0b0a-4908-8706-050403020101.m4a'), true);
  assert.equal(isRawPath('../etc/passwd'), false);
});

test('probe check accepts one short audio stream only', () => {
  assert.deepEqual(checkProbe({ streams: [{ codec_type: 'audio' }], format: { duration: '2.4' } }), { ok: true, durationMs: 2400 });
  assert.equal(checkProbe({ streams: [{ codec_type: 'audio' }, { codec_type: 'video' }], format: { duration: '2' } }).ok, false);
  assert.equal(checkProbe({ streams: [{ codec_type: 'video' }], format: { duration: '2' } }).ok, false);
  assert.equal(checkProbe({ streams: [{ codec_type: 'audio' }], format: { duration: '40' } }).ok, false);
  assert.equal(checkProbe({ streams: [{ codec_type: 'audio' }], format: { duration: '0.05' } }).ok, false);
  assert.equal(checkProbe({}).ok, false);
});

test('credit only when opted in and sensible', () => {
  assert.equal(creditFor(true, '  Aisha,   Maiduguri '), 'Aisha, Maiduguri');
  assert.equal(creditFor(false, 'Aisha'), null);
  assert.equal(creditFor(true, '<b>x</b>'), null);
  assert.equal(creditFor(true, null), null);
});

test('cleaning re-encodes to mono AAC and strips metadata', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'clean-test-'));
  try {
    const input = join(dir, 'in.m4a');
    const output = join(dir, 'out.m4a');
    // A 2-second tone with a title and a location tag that must not survive.
    execFileSync('ffmpeg', [
      '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
      '-ac', '2', '-c:a', 'aac', '-metadata', 'title=secret-title', '-metadata', 'location=+12.34+056.78/', input,
    ]);
    await clean(input, output);
    const info = await probe(output);
    assert.equal(checkProbe(info).ok, true);
    assert.equal(info.streams[0].channels, 1);
    assert.equal(info.streams[0].codec_name, 'aac');
    const tags = JSON.stringify({ ...(info.format.tags ?? {}), ...(info.streams[0].tags ?? {}) });
    assert.doesNotMatch(tags, /secret-title|12\.34/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('files that are not audio are refused', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bad-test-'));
  try {
    const bad = join(dir, 'bad.m4a');
    writeFileSync(bad, '<html><script>alert(1)</script></html>');
    await assert.rejects(probe(bad));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
