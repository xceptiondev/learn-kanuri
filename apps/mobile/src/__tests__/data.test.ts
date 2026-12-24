/**
 * Runs the app's real SQL against a real SQLite engine (Node's built-in) and
 * checks content-pack verification end to end, including tampering.
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createTestDb } from '../test-utils/nodeSqlite';

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: async (_alg: string, text: string) => require('node:crypto').createHash('sha256').update(text, 'utf8').digest('hex'),
  randomUUID: () => require('node:crypto').randomUUID(),
  getRandomValues: (a: Uint8Array) => a,
}));
jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn() } }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('../content/manifest', () => ({ BUNDLED_PACK_MANIFEST: { version: 1, sha256: 'x' }, BUNDLED_PACK_ASSET: 1 }));

import { loadPackText } from '../content/loader';
import { isPlaceholder, verifyPack } from '../content/pack';
import { getSetting, migrate, SCHEMA_VERSION } from '../db/schema';
import { createProfile, deleteProfile, getActiveProfileId, listProfiles, MAX_PROFILES, setActiveProfileId } from '../profiles/repo';

const ROOT = join(__dirname, '..', '..');
const manifestSource = readFileSync(join(ROOT, 'src/content/manifest.ts'), 'utf8');
const V = Number(/version: (\d+)/.exec(manifestSource)?.[1]);
const packText = readFileSync(join(ROOT, `assets/content/pack-v${V}.pack`), 'utf8');
const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex');
const hasher = async (t: string) => sha(t);

async function freshDb() {
  const db = createTestDb();
  await migrate(db as never);
  return db;
}

describe('bundled content pack', () => {
  test('manifest checksum matches the shipped pack file', () => {
    const match = manifestSource.match(/sha256: '([a-f0-9]{64})'/);
    expect(match?.[1]).toBe(sha(packText));
  });

  test('every Kanuri field is a marked placeholder (no invented Kanuri)', () => {
    const pack = JSON.parse(packText);
    for (const e of pack.entries) expect(isPlaceholder(e.kanuri)).toBe(true);
  });

  test('verifies and parses', async () => {
    const r = await verifyPack(packText, { version: V, sha256: sha(packText) }, hasher);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.placeholderCount).toBe(r.pack.entries.length);
  });

  test('a single changed character is rejected', async () => {
    const tampered = packText.replace('hello', 'hellO');
    const r = await verifyPack(tampered, { version: V, sha256: sha(packText) }, hasher);
    expect(r).toEqual({ ok: false, reason: 'checksum_mismatch' });
  });

  test('valid checksum but wrong shape or version is rejected', async () => {
    const bad = JSON.stringify({ format: 'learn-kanuri-pack', version: 1, entries: [{ id: 1 }] });
    expect(await verifyPack(bad, { version: 1, sha256: sha(bad) }, hasher)).toEqual({ ok: false, reason: 'invalid_schema' });
    expect(await verifyPack('{not json', { version: 1, sha256: sha('{not json') }, hasher)).toEqual({ ok: false, reason: 'invalid_json' });
    expect(await verifyPack(packText, { version: V + 1, sha256: sha(packText) }, hasher)).toEqual({ ok: false, reason: 'version_mismatch' });
    expect(await verifyPack(packText, { version: V, sha256: 'not-a-hash' }, hasher)).toEqual({ ok: false, reason: 'checksum_mismatch' });
  });
});

describe('on-device database', () => {
  test('migrations run and are idempotent', async () => {
    const db = await freshDb();
    await migrate(db as never);
    expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(SCHEMA_VERSION);
  });

  test('verified pack imports; tampered pack leaves existing content untouched', async () => {
    const db = await freshDb();
    const ok = await loadPackText(db as never, packText, { version: V, sha256: sha(packText) });
    expect(ok).toMatchObject({ status: 'imported', version: V });
    const n = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM entries'))?.n;
    expect(n).toBe(JSON.parse(packText).entries.length);
    expect(await getSetting(db as never, 'pack_version')).toBe(String(V));

    const bad = await loadPackText(db as never, packText.replace('mother', 'MOTHER'), { version: V, sha256: sha(packText) });
    expect(bad).toEqual({ status: 'rejected', reason: 'checksum_mismatch' });
    expect((await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) n FROM entries WHERE english = 'mother'"))?.n).toBe(1);
  });

  test('profiles: create, activate, delete, and limit', async () => {
    const db = await freshDb();
    const kid = await createProfile(db as never, { nickname: '  Amina  ', avatar: 'sun', ageBand: 'kids', mode: 'kids' });
    expect(kid.nickname).toBe('Amina');
    await setActiveProfileId(db as never, kid.id);
    expect(await getActiveProfileId(db as never)).toBe(kid.id);
    await deleteProfile(db as never, kid.id);
    expect(await getActiveProfileId(db as never)).toBeNull();
    for (let i = 0; i < MAX_PROFILES; i++) {
      await createProfile(db as never, { nickname: `L${i}`, avatar: 'sun', ageBand: 'adult', mode: 'reader' });
    }
    await expect(createProfile(db as never, { nickname: 'x', avatar: 'sun', ageBand: 'adult', mode: 'reader' })).rejects.toThrow('profile_limit');
    expect((await listProfiles(db as never)).length).toBe(MAX_PROFILES);
  });

  test('database refuses invalid age bands and modes', async () => {
    const db = await freshDb();
    expect(() =>
      db.raw.prepare('INSERT INTO learner_profiles VALUES (?,?,?,?,?,?)').run(randomUUID(), 'x', 'sun', 'baby', 'kids', 0),
    ).toThrow(/CHECK/);
    expect(() =>
      db.raw.prepare('INSERT INTO learner_profiles VALUES (?,?,?,?,?,?)').run(randomUUID(), 'x', 'sun', 'kids', 'admin', 0),
    ).toThrow(/CHECK/);
  });

  test('profile table stores no exact age or birth date column', async () => {
    const db = await freshDb();
    const cols = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(learner_profiles)')).map((c) => c.name);
    expect(cols).toEqual(['id', 'nickname', 'avatar', 'age_band', 'mode', 'created_at']);
  });
});
