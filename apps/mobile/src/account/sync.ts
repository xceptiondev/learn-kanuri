import type { SQLiteDatabase } from 'expo-sqlite';

import { inTransaction } from '../db/schema';

/**
 * Two-way sync of one adult learner's progress with their account.
 *
 * Every merge rule only ever keeps the better or newer value, so syncing in
 * any order, any number of times, from any number of phones ends in the same
 * place and never loses progress:
 * - lessons: most stars, best score, latest completion
 * - reviews: the most recently practised copy of each word
 * - saved words: the latest save or removal wins
 * - daily XP: the higher figure for each day
 * - stories: furthest line, first finish
 */

type Db = Pick<SQLiteDatabase, 'getAllAsync' | 'runAsync' | 'execAsync' | 'getFirstAsync'> &
  Partial<Pick<SQLiteDatabase, 'withExclusiveTransactionAsync' | 'withTransactionAsync'>>;

export type SyncTable = 'sync_lessons' | 'sync_reviews' | 'sync_saved' | 'sync_days' | 'sync_stories';
export const SYNC_TABLES: readonly SyncTable[] = ['sync_lessons', 'sync_reviews', 'sync_saved', 'sync_days', 'sync_stories'];

/** What the server holds (user_id is added and checked by the remote side). */
export interface RemoteRows {
  sync_lessons: { lesson_id: string; stars: number; best_score: number; completed_at: string }[];
  sync_reviews: {
    entry_id: string;
    box: number;
    due_day: string;
    correct: number;
    wrong: number;
    last_seen: string;
  }[];
  sync_saved: { entry_id: string; deleted: boolean; changed_at: string }[];
  sync_days: { day: string; xp: number }[];
  sync_stories: { story_id: string; last_line: number; finished_at: string | null }[];
}

export interface SyncRemote {
  pull<T extends SyncTable>(table: T): Promise<RemoteRows[T]>;
  push<T extends SyncTable>(table: T, rows: RemoteRows[T]): Promise<void>;
}

export interface SyncResult {
  pulled: number;
  pushed: number;
}

// The same limits the server enforces (supabase/migrations/0002), so one odd
// row never makes a whole upload fail.
const LESSON_ID = /^[A-Za-z0-9_-]{1,80}$/;
const ITEM_ID = /^[A-Za-z0-9_-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.trunc(Number(v) || 0)));
const ms = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
};
const iso = (t: number) => new Date(t).toISOString();

interface Lesson {
  stars: number;
  best: number;
  at: number;
}
interface Review {
  box: number;
  due: string;
  correct: number;
  wrong: number;
  seen: number;
}
interface Saved {
  deleted: boolean;
  at: number;
}
interface Story {
  line: number;
  finished: number | null;
}

export interface SyncState {
  lessons: Map<string, Lesson>;
  reviews: Map<string, Review>;
  saved: Map<string, Saved>;
  days: Map<string, number>;
  stories: Map<string, Story>;
}

const emptyState = (): SyncState => ({
  lessons: new Map(),
  reviews: new Map(),
  saved: new Map(),
  days: new Map(),
  stories: new Map(),
});

export function fromRemote(r: RemoteRows): SyncState {
  const s = emptyState();
  for (const x of r.sync_lessons) {
    const at = ms(x.completed_at);
    if (LESSON_ID.test(x.lesson_id) && at !== null)
      s.lessons.set(x.lesson_id, { stars: clampInt(x.stars, 0, 3), best: clampInt(x.best_score, 0, 1000), at });
  }
  for (const x of r.sync_reviews) {
    const seen = ms(x.last_seen);
    if (ITEM_ID.test(x.entry_id) && DAY.test(x.due_day) && seen !== null)
      s.reviews.set(x.entry_id, {
        box: clampInt(x.box, 0, 6),
        due: x.due_day,
        correct: clampInt(x.correct, 0, 1_000_000),
        wrong: clampInt(x.wrong, 0, 1_000_000),
        seen,
      });
  }
  for (const x of r.sync_saved) {
    const at = ms(x.changed_at);
    if (ITEM_ID.test(x.entry_id) && at !== null) s.saved.set(x.entry_id, { deleted: x.deleted === true, at });
  }
  for (const x of r.sync_days) if (DAY.test(x.day)) s.days.set(x.day, clampInt(x.xp, 0, 100_000));
  for (const x of r.sync_stories)
    if (ITEM_ID.test(x.story_id)) s.stories.set(x.story_id, { line: clampInt(x.last_line, 1, 1000), finished: ms(x.finished_at) });
  return s;
}

export async function readLocal(db: Db, profileId: string): Promise<SyncState> {
  const s = emptyState();
  const lessons = await db.getAllAsync<{ lesson_id: string; stars: number; best_score: number; completed_at: number }>(
    'SELECT lesson_id, stars, best_score, completed_at FROM lesson_progress WHERE profile_id = ?',
    profileId,
  );
  for (const x of lessons) if (LESSON_ID.test(x.lesson_id))
    s.lessons.set(x.lesson_id, { stars: clampInt(x.stars, 0, 3), best: clampInt(x.best_score, 0, 1000), at: x.completed_at });
  const reviews = await db.getAllAsync<{ entry_id: string; box: number; due_day: string; correct: number; wrong: number; last_seen: number }>(
    'SELECT entry_id, box, due_day, correct, wrong, last_seen FROM progress WHERE profile_id = ?',
    profileId,
  );
  for (const x of reviews) if (ITEM_ID.test(x.entry_id))
    s.reviews.set(x.entry_id, {
      box: x.box,
      due: x.due_day,
      correct: clampInt(x.correct, 0, 1_000_000),
      wrong: clampInt(x.wrong, 0, 1_000_000),
      seen: x.last_seen,
    });
  const removed = await db.getAllAsync<{ entry_id: string; removed_at: number }>(
    'SELECT entry_id, removed_at FROM favourite_removals WHERE profile_id = ?',
    profileId,
  );
  for (const x of removed) if (ITEM_ID.test(x.entry_id)) s.saved.set(x.entry_id, { deleted: true, at: x.removed_at });
  const saved = await db.getAllAsync<{ entry_id: string; created_at: number }>(
    'SELECT entry_id, created_at FROM favourites WHERE profile_id = ?',
    profileId,
  );
  for (const x of saved) if (ITEM_ID.test(x.entry_id)) s.saved.set(x.entry_id, { deleted: false, at: x.created_at });
  const days = await db.getAllAsync<{ day: string; xp: number }>('SELECT day, xp FROM activity WHERE profile_id = ?', profileId);
  for (const x of days) s.days.set(x.day, clampInt(x.xp, 0, 100_000));
  const stories = await db.getAllAsync<{ story_id: string; last_line: number; finished_at: number | null }>(
    'SELECT story_id, last_line, finished_at FROM story_reads WHERE profile_id = ?',
    profileId,
  );
  for (const x of stories) if (ITEM_ID.test(x.story_id))
    s.stories.set(x.story_id, { line: clampInt(x.last_line, 1, 1000), finished: x.finished_at });
  return s;
}

function mergeMaps<V>(a: Map<string, V>, b: Map<string, V>, pick: (x: V, y: V) => V): Map<string, V> {
  const out = new Map(a);
  for (const [k, v] of b) {
    const mine = out.get(k);
    out.set(k, mine === undefined ? v : pick(mine, v));
  }
  return out;
}

export function merge(a: SyncState, b: SyncState): SyncState {
  return {
    lessons: mergeMaps(a.lessons, b.lessons, (x, y) => ({
      stars: Math.max(x.stars, y.stars),
      best: Math.max(x.best, y.best),
      at: Math.max(x.at, y.at),
    })),
    reviews: mergeMaps(a.reviews, b.reviews, (x, y) => {
      if (x.seen !== y.seen) return x.seen > y.seen ? x : y;
      return x.box >= y.box ? x : y;
    }),
    saved: mergeMaps(a.saved, b.saved, (x, y) => {
      if (x.at !== y.at) return x.at > y.at ? x : y;
      return x.deleted ? y : x; // a tie keeps the word saved
    }),
    days: mergeMaps(a.days, b.days, Math.max),
    stories: mergeMaps(a.stories, b.stories, (x, y) => {
      const finished = [x.finished, y.finished].filter((v): v is number => v !== null);
      return { line: Math.max(x.line, y.line), finished: finished.length ? Math.min(...finished) : null };
    }),
  };
}

export function toRemote(s: SyncState): RemoteRows {
  return {
    sync_lessons: [...s.lessons].map(([lesson_id, v]) => ({ lesson_id, stars: v.stars, best_score: v.best, completed_at: iso(v.at) })),
    sync_reviews: [...s.reviews].map(([entry_id, v]) => ({
      entry_id,
      box: v.box,
      due_day: v.due,
      correct: v.correct,
      wrong: v.wrong,
      last_seen: iso(v.seen),
    })),
    sync_saved: [...s.saved].map(([entry_id, v]) => ({ entry_id, deleted: v.deleted, changed_at: iso(v.at) })),
    sync_days: [...s.days].map(([day, xp]) => ({ day, xp })),
    sync_stories: [...s.stories].map(([story_id, v]) => ({
      story_id,
      last_line: v.line,
      finished_at: v.finished === null ? null : iso(v.finished),
    })),
  };
}

function rowsOf(r: RemoteRows, t: SyncTable): Record<string, unknown>[] {
  switch (t) {
    case 'sync_lessons':
      return r.sync_lessons;
    case 'sync_reviews':
      return r.sync_reviews;
    case 'sync_saved':
      return r.sync_saved;
    case 'sync_days':
      return r.sync_days;
    case 'sync_stories':
      return r.sync_stories;
  }
}

/** The row's key within its table (the server adds user_id). */
function keyOf(t: SyncTable, row: Record<string, unknown>): string {
  switch (t) {
    case 'sync_lessons':
      return String(row.lesson_id);
    case 'sync_reviews':
    case 'sync_saved':
      return String(row.entry_id);
    case 'sync_days':
      return String(row.day);
    case 'sync_stories':
      return String(row.story_id);
  }
}

/** Rows of `next` that the server does not already hold exactly. */
function changedRows(table: SyncTable, next: RemoteRows, server: RemoteRows): Record<string, unknown>[] {
  const before = new Map<string, string>();
  for (const row of rowsOf(server, table)) before.set(keyOf(table, row), JSON.stringify(row));
  return rowsOf(next, table).filter((row) => before.get(keyOf(table, row)) !== JSON.stringify(row));
}

export async function pullAll(remote: SyncRemote): Promise<RemoteRows> {
  return {
    sync_lessons: await remote.pull('sync_lessons'),
    sync_reviews: await remote.pull('sync_reviews'),
    sync_saved: await remote.pull('sync_saved'),
    sync_days: await remote.pull('sync_days'),
    sync_stories: await remote.pull('sync_stories'),
  };
}

async function writeLocal(db: Db, profileId: string, s: SyncState): Promise<void> {
  await inTransaction(db as SQLiteDatabase, async (tx) => {
    for (const [id, v] of s.lessons)
      await tx.runAsync(
        `INSERT INTO lesson_progress (profile_id, lesson_id, stars, best_score, completed_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (profile_id, lesson_id) DO UPDATE SET stars = excluded.stars, best_score = excluded.best_score, completed_at = excluded.completed_at`,
        profileId, id, v.stars, v.best, v.at,
      );
    for (const [id, v] of s.reviews)
      await tx.runAsync(
        `INSERT INTO progress (profile_id, entry_id, box, due_day, correct, wrong, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (profile_id, entry_id) DO UPDATE SET box = excluded.box, due_day = excluded.due_day,
           correct = excluded.correct, wrong = excluded.wrong, last_seen = excluded.last_seen`,
        profileId, id, v.box, v.due, v.correct, v.wrong, v.seen,
      );
    for (const [id, v] of s.saved) {
      if (v.deleted) {
        await tx.runAsync('DELETE FROM favourites WHERE profile_id = ? AND entry_id = ?', profileId, id);
        await tx.runAsync(
          `INSERT INTO favourite_removals (profile_id, entry_id, removed_at) VALUES (?, ?, ?)
           ON CONFLICT (profile_id, entry_id) DO UPDATE SET removed_at = excluded.removed_at`,
          profileId, id, v.at,
        );
      } else {
        await tx.runAsync(
          `INSERT INTO favourites (profile_id, entry_id, created_at) VALUES (?, ?, ?)
           ON CONFLICT (profile_id, entry_id) DO UPDATE SET created_at = excluded.created_at`,
          profileId, id, v.at,
        );
        await tx.runAsync('DELETE FROM favourite_removals WHERE profile_id = ? AND entry_id = ?', profileId, id);
      }
    }
    for (const [day, xp] of s.days)
      await tx.runAsync(
        'INSERT INTO activity (profile_id, day, xp) VALUES (?, ?, ?) ON CONFLICT (profile_id, day) DO UPDATE SET xp = excluded.xp',
        profileId, day, xp,
      );
    for (const [id, v] of s.stories)
      await tx.runAsync(
        `INSERT INTO story_reads (profile_id, story_id, last_line, finished_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (profile_id, story_id) DO UPDATE SET last_line = excluded.last_line, finished_at = excluded.finished_at`,
        profileId, id, v.line, v.finished,
      );
  });
}

const PUSH_BATCH = 500;

export async function syncProfile(db: Db, remote: SyncRemote, profileId: string): Promise<SyncResult> {
  const pulled = await pullAll(remote);
  const server = fromRemote(pulled);
  const next = merge(await readLocal(db, profileId), server);
  await writeLocal(db, profileId, next);
  // Compare in the server's own (normalised) form so unchanged rows are not re-sent.
  const before = toRemote(server);
  const after = toRemote(next);
  let pushed = 0;
  for (const t of SYNC_TABLES) {
    const rows = changedRows(t, after, before);
    for (let i = 0; i < rows.length; i += PUSH_BATCH) {
      const batch = rows.slice(i, i + PUSH_BATCH);
      await remote.push(t, batch as never);
      pushed += batch.length;
    }
  }
  const pulledCount = SYNC_TABLES.reduce((n, t) => n + rowsOf(pulled, t).length, 0);
  return { pulled: pulledCount, pushed };
}

/** Everything held for this learner on the phone, for "Download my data". */
export async function localExport(db: Db, profileId: string) {
  return toRemote(await readLocal(db, profileId));
}
