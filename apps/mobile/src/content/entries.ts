import type { SQLiteDatabase } from 'expo-sqlite';

import { likePattern, searchTokens } from './search';

type Db = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync' | 'runAsync'>;

export interface Entry {
  id: string;
  kind: 'word' | 'phrase' | 'proverb';
  kanuri: string;
  kanuri_ajami: string | null;
  english: string;
  hausa: string | null;
  category: string | null;
  part_of_speech: string | null;
  example_kanuri: string | null;
  example_english: string | null;
  note: string | null;
  audio: string | null;
  dialect: string | null;
}

const COLUMNS =
  'id, kind, kanuri, kanuri_ajami, english, hausa, category, part_of_speech, example_kanuri, example_english, note, audio, dialect';

/** Most results a list shows at once; the learner narrows the search for more. */
export const RESULT_LIMIT = 100;

export interface EntryQuery {
  text?: string;
  kind?: Entry['kind'];
  category?: string | null;
  /** Only this learner's saved entries. */
  savedBy?: string | null;
}

/**
 * Finds entries. Every value is bound as a parameter; the learner's words only
 * ever reach SQL as LIKE patterns with wildcards escaped.
 */
export async function findEntries(db: Db, q: EntryQuery): Promise<Entry[]> {
  const where: string[] = [];
  const params: (string | number)[] = [];
  const tokens = searchTokens(q.text ?? '');
  for (const token of tokens) {
    where.push("e.search_text LIKE ? ESCAPE '\\'");
    params.push(likePattern(token));
  }
  if (q.kind) {
    where.push('e.kind = ?');
    params.push(q.kind);
  }
  if (q.category) {
    where.push('e.category = ?');
    params.push(q.category);
  }
  let join = '';
  if (q.savedBy) {
    join = 'JOIN favourites f ON f.entry_id = e.id AND f.profile_id = ?';
    params.unshift(q.savedBy);
  }
  // Best matches first: the whole meaning or the Kanuri as typed, then meanings that start with it.
  const phrase = tokens.join(' ');
  const order = phrase
    ? `CASE WHEN lower(e.english) = ? OR e.search_text = ? OR e.search_text LIKE ? ESCAPE '\\' THEN 0
            WHEN lower(e.english) LIKE ? ESCAPE '\\' THEN 1 ELSE 2 END, e.english COLLATE NOCASE`
    : 'e.english COLLATE NOCASE';
  if (phrase) {
    const esc = phrase.replace(/[\\%_]/g, (c) => `\\${c}`);
    params.push(phrase, phrase, `${esc} %`, `${esc}%`);
  }
  params.push(RESULT_LIMIT);
  const sql = `SELECT ${COLUMNS.split(', ')
    .map((c) => `e.${c}`)
    .join(', ')} FROM entries e ${join} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT ?`;
  return db.getAllAsync<Entry>(sql, ...params);
}

export async function getEntry(db: Db, id: string): Promise<Entry | null> {
  return db.getFirstAsync<Entry>(`SELECT ${COLUMNS} FROM entries WHERE id = ?`, id);
}

/** Categories that have at least one entry of this kind, in a stable order. */
export async function categoriesWith(db: Db, kind: Entry['kind']): Promise<string[]> {
  const rows = await db.getAllAsync<{ category: string }>(
    'SELECT DISTINCT category FROM entries WHERE kind = ? AND category IS NOT NULL ORDER BY category',
    kind,
  );
  return rows.map((r) => r.category);
}

export async function isSaved(db: Db, profileId: string, entryId: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM favourites WHERE profile_id = ? AND entry_id = ?',
    profileId,
    entryId,
  );
  return (row?.n ?? 0) > 0;
}

/** Saves or un-saves an entry for one learner. Returns the new state. */
export async function toggleSaved(db: Db, profileId: string, entryId: string, now = Date.now()): Promise<boolean> {
  if (await isSaved(db, profileId, entryId)) {
    await db.runAsync('DELETE FROM favourites WHERE profile_id = ? AND entry_id = ?', profileId, entryId);
    // Kept so an account's other phones learn about the removal (Phase 5 sync).
    await db.runAsync(
      `INSERT INTO favourite_removals (profile_id, entry_id, removed_at) VALUES (?, ?, ?)
       ON CONFLICT(profile_id, entry_id) DO UPDATE SET removed_at = excluded.removed_at`,
      profileId,
      entryId,
      now,
    );
    return false;
  }
  await db.runAsync('INSERT INTO favourites (profile_id, entry_id, created_at) VALUES (?, ?, ?)', profileId, entryId, now);
  await db.runAsync('DELETE FROM favourite_removals WHERE profile_id = ? AND entry_id = ?', profileId, entryId);
  return true;
}

export async function savedCount(db: Db, profileId: string): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM favourites f JOIN entries e ON e.id = f.entry_id WHERE f.profile_id = ?',
    profileId,
  );
  return row?.n ?? 0;
}

/** Every entry, for building the course (content stays small enough to hold in memory). */
export async function allEntries(db: Db): Promise<Entry[]> {
  return db.getAllAsync<Entry>(`SELECT ${COLUMNS} FROM entries ORDER BY id`);
}
