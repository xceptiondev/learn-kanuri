import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { cleanCode, describeEntry, publicAudioUrl, seconds } from '../src/util.js';

test('authenticator codes: 6 digits only', () => {
  assert.equal(cleanCode(' 123 456 '), '123456');
  assert.equal(cleanCode('12345'), null);
  assert.equal(cleanCode('1234567'), null);
  assert.equal(cleanCode(undefined), null);
});

test('public audio links only for published clip paths', () => {
  const p = 'https://x.supabase.co';
  assert.equal(
    publicAudioUrl(p, 'community/K0001/0f0e0d0c-0b0a-4908-8706-050403020100.m4a'),
    'https://x.supabase.co/storage/v1/object/public/audio/community/K0001/0f0e0d0c-0b0a-4908-8706-050403020100.m4a',
  );
  assert.equal(publicAudioUrl(p, '../secret'), null);
  assert.equal(publicAudioUrl(p, 'community/K0001/../../x'), null);
  assert.equal(publicAudioUrl(p, null), null);
});

test('words show checked Kanuri only', () => {
  const entries = { K1: { english: 'water', kanuri: '[KANURI: x]' }, K2: { english: 'fire', kanuri: 'Real' } };
  assert.deepEqual(describeEntry(entries, 'K1'), { english: 'water', kanuri: null });
  assert.deepEqual(describeEntry(entries, 'K2'), { english: 'fire', kanuri: 'Real' });
  assert.equal(describeEntry(entries, 'nope').kanuri, null);
  assert.equal(seconds(2400), '2.4 s');
});

test('the page locks down scripts and connections', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /script-src 'self'/);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /connect-src https:\/\/fkeoekcwxglutuzzfixy\.supabase\.co;/);
  assert.match(html, /noindex/);
  assert.doesNotMatch(html, /sb_secret_/);
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /innerHTML|sb_secret_|service_role/);
});

test('public pages are built, with unfilled details clearly marked', async () => {
  const { execFileSync } = await import('node:child_process');
  execFileSync('node', ['build.mjs'], { cwd: new URL('..', import.meta.url), stdio: 'pipe' });
  for (const page of ['privacy.html', 'terms.html', 'delete-account.html']) {
    const html = readFileSync(new URL(`../dist/${page}`, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /\{\{/, `${page} has unreplaced fields`);
    assert.match(html, /default-src 'none'/);
    assert.doesNotMatch(html, /<script/);
  }
  const privacy = readFileSync(new URL('../dist/privacy.html', import.meta.url), 'utf8');
  assert.match(privacy, /European Union/);
  assert.match(privacy, /18/);
});
