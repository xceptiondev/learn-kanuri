/**
 * Phase 2 data layer against a real SQLite engine: forgiving search, filters,
 * per-learner saved words, and upgrading a Phase 1 database in place.
 */
import { createHash } from 'node:crypto';

import { createTestDb } from '../test-utils/nodeSqlite';

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: async (_a: string, t: string) => require('node:crypto').createHash('sha256').update(t, 'utf8').digest('hex'),
  randomUUID: () => require('node:crypto').randomUUID(),
  getRandomValues: (a: Uint8Array) => a,
}));
jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn() } }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('../content/manifest', () => ({ BUNDLED_PACK_MANIFEST: { version: 1, sha256: 'x' }, BUNDLED_PACK_ASSET: 1 }));

import { categoriesWith, findEntries, getEntry, savedCount, toggleSaved } from '../content/entries';
import { loadPackText } from '../content/loader';
import { buildSearchText, foldForSearch, likePattern, searchTokens } from '../content/search';
import { migrate, MIGRATIONS } from '../db/schema';
import { createProfile, deleteProfile } from '../profiles/repo';

// Test-only strings: "Tǝst" spellings exercise the folding, they are not Kanuri words.
const PACK = {
  format: 'learn-kanuri-pack',
  version: 7,
  entries: [
    { id: 'T1', kind: 'word', category: 'food', kanuri: 'Kǝtǝst', english: 'water', hausa: 'ruwa', source: 's', licence: 'l' },
    { id: 'T2', kind: 'word', category: 'food', kanuri: 'Ɗubtest', english: 'bread', source: 's', licence: 'l' },
    { id: 'T3', kind: 'phrase', category: 'market', kanuri: 'Phrasetest', english: 'how much is the water?', source: 's', licence: 'l' },
    { id: 'T4', kind: 'word', category: 'greetings', kanuri: '[KANURI: hello]', english: 'hello', source: 's', licence: 'l', audio: 'T4.m4a' },
    { id: 'T5', kind: 'word', category: 'numbers', kanuri: 'Pct', english: '100% sure_thing', source: 's', licence: 'l' },
  ],
};
const text = JSON.stringify(PACK);
const sha = createHash('sha256').update(text, 'utf8').digest('hex');

async function loaded() {
  const db = createTestDb();
  await migrate(db as never);
  const r = await loadPackText(db as never, text, { version: 7, sha256: sha });
  expect(r.status).toBe('imported');
  return db;
}
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe('folding', () => {
  test('special letters, case and accents fold to plain letters', () => {
    expect(foldForSearch('Kǝtǝst')).toBe('ketest');
    expect(foldForSearch('ƊƁƘ ƳŊ')).toBe('dbk yng');
    expect(foldForSearch('Ɍɍ')).toBe('rr');
    expect(foldForSearch('Café, naïve!')).toBe('cafe naive');
    expect(searchTokens('  Kǝ   WATER  ')).toEqual(['ke', 'water']);
  });
  test('placeholders are not searchable as Kanuri', () => {
    expect(buildSearchText({ kanuri: '[KANURI: hello]', english: 'hello' }, true)).toBe('hello');
  });
  test('LIKE wildcards typed by a learner are literal', () => {
    expect(likePattern('100%')).toBe('%100\\%%');
    expect(likePattern('a_b')).toBe('%a\\_b%');
  });
});

describe('finding entries', () => {
  test('Kanuri found with or without its special letters, English and Hausa too', async () => {
    const db = await loaded();
    expect(ids(await findEntries(db as never, { text: 'kǝtǝst' }))).toEqual(['T1']);
    expect(ids(await findEntries(db as never, { text: 'ketest' }))).toEqual(['T1']);
    expect(ids(await findEntries(db as never, { text: 'dubtest' }))).toEqual(['T2']);
    expect(ids(await findEntries(db as never, { text: 'RUWA' }))).toEqual(['T1']);
  });

  test('exact matches come first; every word must match', async () => {
    const db = await loaded();
    expect(ids(await findEntries(db as never, { text: 'water' }))).toEqual(['T1', 'T3']);
    expect(ids(await findEntries(db as never, { text: 'water much' }))).toEqual(['T3']);
  });

  test('kind and category filters', async () => {
    const db = await loaded();
    expect(ids(await findEntries(db as never, { kind: 'phrase' }))).toEqual(['T3']);
    expect(ids(await findEntries(db as never, { kind: 'word', category: 'food' }))).toEqual(['T2', 'T1']);
    expect(await categoriesWith(db as never, 'word')).toEqual(['food', 'greetings', 'numbers']);
  });

  test('symbols are ignored, never treated as wildcards', async () => {
    const db = await loaded();
    expect(ids(await findEntries(db as never, { text: '100%' }))).toEqual(['T5']);
    expect(await findEntries(db as never, { text: '%' })).toHaveLength(5); // nothing to search for: everything
    expect(ids(await findEntries(db as never, { text: 'sure_thing' }))).toEqual(['T5']);
  });

  test('entry details include the new Phase 2 fields', async () => {
    const db = await loaded();
    expect(await getEntry(db as never, 'T4')).toMatchObject({ id: 'T4', audio: 'T4.m4a', category: 'greetings' });
    expect(await getEntry(db as never, 'nope')).toBeNull();
  });
});

describe('saved words', () => {
  test('each learner has their own list; deleting a learner deletes their list', async () => {
    const db = await loaded();
    const a = await createProfile(db as never, { nickname: 'A', avatar: 'sun', ageBand: 'adult', mode: 'reader' });
    const b = await createProfile(db as never, { nickname: 'B', avatar: 'moon', ageBand: 'kids', mode: 'kids' });
    expect(await toggleSaved(db as never, a.id, 'T1')).toBe(true);
    expect(await toggleSaved(db as never, a.id, 'T3')).toBe(true);
    expect(await toggleSaved(db as never, b.id, 'T2')).toBe(true);
    expect(ids(await findEntries(db as never, { savedBy: a.id }))).toEqual(['T3', 'T1']);
    expect(ids(await findEntries(db as never, { savedBy: a.id, text: 'bread' }))).toEqual([]);
    expect(await toggleSaved(db as never, a.id, 'T3')).toBe(false);
    expect(await savedCount(db as never, a.id)).toBe(1);

    await deleteProfile(db as never, a.id);
    expect((await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM favourites WHERE profile_id = ?', a.id))?.n).toBe(0);
    expect(await savedCount(db as never, b.id)).toBe(1);
  });
});

describe('upgrade', () => {
  test('a Phase 1 database upgrades in place and keeps its learners', async () => {
    const db = createTestDb();
    await db.execAsync(`PRAGMA foreign_keys = ON; ${MIGRATIONS[0]}; PRAGMA user_version = 1;`);
    await db.execAsync(
      "INSERT INTO learner_profiles (id, nickname, avatar, age_band, mode, created_at) VALUES ('p1', 'Baba', 'sun', 'adult', 'reader', 0)",
    );
    await migrate(db as never);
    await migrate(db as never); // running again is harmless
    const cols = (await db.getAllAsync<{ name: string }>('PRAGMA table_info(entries)')).map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(['search_text', 'audio', 'example_kanuri', 'note']));
    expect((await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM learner_profiles'))?.n).toBe(1);
    expect(await toggleSaved(db as never, 'p1', 'T1')).toBe(true);
  });
});
