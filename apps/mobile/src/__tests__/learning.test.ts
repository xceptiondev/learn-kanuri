/** Phase 3 logic: scheduling, rewards, course, exercises, and progress in a real SQLite database. */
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

import type { Entry } from '../content/entries';
import { loadPackText } from '../content/loader';
import { migrate } from '../db/schema';
import { allLessons, buildCourse, nextLesson, openLessons } from '../learning/course';
import { addDays, dayKey } from '../learning/days';
import { makeExercises, orderMatches, seededRng, typedMatches } from '../learning/exercises';
import { completeLesson, dueEntries, getStats, lessonStars, passedSet, recordAnswer } from '../learning/progress';
import { bestStreak, levelFor, starsFor, streakFrom } from '../learning/rewards';
import { dueAfter, nextBox } from '../learning/srs';
import { createProfile, deleteProfile } from '../profiles/repo';

const e = (id: string, o: Partial<Entry> = {}): Entry => ({
  id,
  kind: 'word',
  kanuri: `[KANURI: ${id}]`,
  kanuri_ajami: null,
  english: `meaning ${id}`,
  hausa: null,
  category: 'greetings',
  part_of_speech: null,
  example_kanuri: null,
  example_english: null,
  note: null,
  audio: null,
  dialect: null,
  ...o,
});

describe('days, scheduling and rewards', () => {
  test('day keys and adding days cross months and years', () => {
    expect(dayKey(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
  test('right answers climb the boxes, a wrong one starts over', () => {
    expect(nextBox(0, true)).toBe(1);
    expect(nextBox(6, true)).toBe(6);
    expect(nextBox(4, false)).toBe(0);
    expect(dueAfter('2026-12-24', 0)).toBe('2026-12-24');
    expect(dueAfter('2026-12-24', 3)).toBe('2026-12-28');
    expect(dueAfter('2026-12-24', 6)).toBe('2027-01-23');
  });
  test('stars, streaks and levels', () => {
    expect([starsFor(5, 5), starsFor(4, 5), starsFor(3, 5), starsFor(2, 5), starsFor(0, 0)]).toEqual([3, 2, 1, 0, 0]);
    const days = new Set(['2026-12-21', '2026-12-22', '2026-12-23']);
    expect(streakFrom(days, '2026-12-23')).toBe(3);
    expect(streakFrom(days, '2026-12-24')).toBe(3); // not lost before today's lesson
    expect(streakFrom(days, '2026-12-25')).toBe(0);
    expect(bestStreak(['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06', '2026-12-07'])).toBe(3);
    expect(levelFor(0)).toEqual({ level: 1, current: 0, next: 50 });
    expect(levelFor(160)).toEqual({ level: 3, current: 150, next: 300 });
    expect(levelFor(3000 + 900).level).toBe(11);
  });
});

describe('course', () => {
  const entries = [
    ...Array.from({ length: 7 }, (_, i) => e(`G${i}`)),
    e('P1', { kind: 'phrase' }),
    e('F1', { category: 'food' }),
    e('X1', { kind: 'proverb' }),
  ];
  test('units follow the category order; lessons of up to 5; a short tail joins the last lesson', () => {
    const units = buildCourse(entries, 'reader');
    expect(units.map((u) => u.category)).toEqual(['greetings', 'food']);
    expect(units[0]!.lessons.map((l) => l.entryIds.length)).toEqual([5, 3]);
    expect(units[0]!.lessons[1]!.entryIds).toContain('P1'); // phrases after words
    expect(allLessons(units).flatMap((l) => l.entryIds)).not.toContain('X1');
  });
  test('children get words only', () => {
    expect(allLessons(buildCourse(entries, 'kids')).flatMap((l) => l.entryIds)).not.toContain('P1');
  });
  test('each lesson opens when the one before it is passed', () => {
    const units = buildCourse(entries, 'reader');
    expect([...openLessons(units, new Set())]).toEqual(['greetings-1']);
    expect([...openLessons(units, new Set(['greetings-1']))]).toEqual(['greetings-1', 'greetings-2']);
    expect(nextLesson(units, new Set(['greetings-1', 'greetings-2']))?.id).toBe('food-1');
    expect(nextLesson(units, new Set(['greetings-1', 'greetings-2', 'food-1']))).toBeNull();
  });
});

describe('exercises', () => {
  const realWord = e('R1', { kanuri: 'Ǝtest', english: 'one', example_kanuri: 'say Ǝtest now', example_english: 'x' });
  const realPhrase = e('R2', { kind: 'phrase', kanuri: 'alpha beta gamma', english: 'phrase meaning' });
  const pool = [realWord, realPhrase, e('R3', { kanuri: 'Kthree', english: 'three' }), e('R4', { kanuri: 'Kfour', english: 'four' }), e('A'), e('B'), e('C'), e('D', { english: 'one' })];
  const always = { hasAudio: () => true, rng: seededRng(7) };

  test('choices hold the answer once, no duplicate meanings, right count', () => {
    for (let seed = 1; seed < 40; seed++) {
      const [x] = makeExercises([realWord], pool, { kids: false, hasAudio: () => false, rng: seededRng(seed) });
      if (x && 'options' in x) {
        expect(x.options).toHaveLength(4);
        expect(x.options.filter((o) => o.id === 'R1')).toHaveLength(1);
        expect(x.options.map((o) => o.id)).not.toContain('D'); // same meaning "one"
        if (x.type === 'kanuri' || x.type === 'blank') expect(x.options.every((o) => !o.kanuri.startsWith('[KANURI'))).toBe(true);
      }
    }
  });
  test('children: three options, only choice types', () => {
    const types = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const [x] = makeExercises([realWord], pool, { kids: true, ...always, rng: seededRng(seed) });
      types.add(x!.type);
      if ('options' in x!) expect(x!.options).toHaveLength(3);
    }
    expect([...types].sort()).toEqual(['kanuri', 'listen', 'meaning']);
  });
  test('adults get typing, ordering and fill-the-gap when the content allows', () => {
    const types = new Set<string>();
    for (let seed = 1; seed < 80; seed++) {
      for (const x of makeExercises([realWord, realPhrase], pool, { kids: false, ...always, rng: seededRng(seed) })) types.add(x.type);
    }
    expect([...types].sort()).toEqual(['blank', 'kanuri', 'listen', 'meaning', 'order', 'type']);
  });
  test('placeholders and words without recordings never get exercises that need them', () => {
    for (let seed = 1; seed < 40; seed++) {
      const [x] = makeExercises([e('A')], pool, { kids: false, hasAudio: () => false, rng: seededRng(seed) });
      expect(['meaning', 'kanuri']).toContain(x!.type);
    }
  });
  test('typed answers forgive special letters and case; order must match', () => {
    expect(typedMatches('etest', realWord)).toBe(true);
    expect(typedMatches(' ƎTEST ', realWord)).toBe(true);
    expect(typedMatches('', realWord)).toBe(false);
    expect(orderMatches(['alpha', 'beta', 'gamma'], realPhrase)).toBe(true);
    expect(orderMatches(['beta', 'alpha', 'gamma'], realPhrase)).toBe(false);
  });
});

describe('progress in the database', () => {
  const PACK = { format: 'learn-kanuri-pack', version: 9, entries: ['T1', 'T2', 'T3'].map((id) => ({ id, kind: 'word', category: 'food', kanuri: `K${id}`, english: id, source: 's', licence: 'l' })) };
  async function setup() {
    const db = createTestDb();
    await migrate(db as never);
    const text = JSON.stringify(PACK);
    await loadPackText(db as never, text, { version: 9, sha256: createHash('sha256').update(text, 'utf8').digest('hex') });
    const p = await createProfile(db as never, { nickname: 'A', avatar: 'sun', ageBand: 'adult', mode: 'reader' });
    return { db: db as never as Parameters<typeof getStats>[0], raw: db, p };
  }

  test('answers schedule reviews, earn XP and build a streak', async () => {
    const { db, p } = await setup();
    const d1 = '2026-12-22';
    await recordAnswer(db, p.id, 'T1', true, d1);
    await recordAnswer(db, p.id, 'T2', false, d1);
    let s = await getStats(db, p.id, d1);
    expect(s).toMatchObject({ xp: 10, todayXp: 10, streak: 1, wordsLearned: 1, due: 1 });
    expect((await dueEntries(db, p.id, d1)).map((x) => x.id)).toEqual(['T2']);
    expect((await dueEntries(db, p.id, addDays(d1, 1))).map((x) => x.id)).toEqual(['T2', 'T1']);

    await recordAnswer(db, p.id, 'T2', true, addDays(d1, 1));
    s = await getStats(db, p.id, addDays(d1, 1));
    expect(s).toMatchObject({ xp: 20, streak: 2, wordsLearned: 2 });
  });

  test('lessons keep their best result; the bonus needs a pass; badges follow', async () => {
    const { db, p } = await setup();
    const today = '2026-12-24';
    expect(await completeLesson(db, p.id, 'food-1', 2, 5, today)).toEqual({ stars: 0, passed: false, bonusXp: 0 });
    expect(await completeLesson(db, p.id, 'food-1', 5, 5, today)).toEqual({ stars: 3, passed: true, bonusXp: 20 });
    await completeLesson(db, p.id, 'food-1', 3, 5, today);
    const stars = await lessonStars(db, p.id);
    expect(stars.get('food-1')).toBe(3);
    expect([...passedSet(stars)]).toEqual(['food-1']);
    expect((await getStats(db, p.id, today)).badges).toContain('firstLesson');
  });

  test('deleting a learner deletes all their progress', async () => {
    const { db, raw, p } = await setup();
    await recordAnswer(db, p.id, 'T1', true, '2026-12-24');
    await completeLesson(db, p.id, 'food-1', 5, 5, '2026-12-24');
    await deleteProfile(raw as never, p.id);
    for (const table of ['progress', 'lesson_progress', 'activity']) {
      expect((await raw.getFirstAsync<{ n: number }>(`SELECT COUNT(*) n FROM ${table}`))?.n).toBe(0);
    }
  });
});
