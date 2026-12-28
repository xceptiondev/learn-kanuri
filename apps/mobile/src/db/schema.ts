import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

type Tx = Pick<SQLiteDatabase, 'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync'>;

/**
 * Exclusive transaction on Android/iOS (no other query can join it).
 * Web, used only for local previews, lacks exclusive transactions, so it
 * falls back to a normal one.
 */
export async function inTransaction(db: SQLiteDatabase, task: (tx: Tx) => Promise<void>): Promise<void> {
  if (Platform.OS === 'web') {
    await db.withTransactionAsync(() => task(db));
    return;
  }
  await db.withExclusiveTransactionAsync((txn) => task(txn));
}

/**
 * On-device schema. Everything here stays on the phone: under-18 profiles
 * never send any of it anywhere (SPEC §3). Migrations are versioned with
 * PRAGMA user_version and only ever move forward.
 */
export const MIGRATIONS: readonly string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS learner_profiles (
    id          TEXT PRIMARY KEY NOT NULL,
    nickname    TEXT NOT NULL CHECK (length(nickname) <= 30),
    avatar      TEXT NOT NULL,
    age_band    TEXT NOT NULL CHECK (age_band IN ('kids','teen','adult')),
    mode        TEXT NOT NULL CHECK (mode IN ('kids','teen','newcomer','reader')),
    created_at  INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS app_settings (
    key   TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS entries (
    id            TEXT PRIMARY KEY NOT NULL,
    kind          TEXT NOT NULL,
    kanuri        TEXT NOT NULL,
    kanuri_ajami  TEXT,
    english       TEXT NOT NULL,
    hausa         TEXT,
    category      TEXT,
    orthography   TEXT NOT NULL DEFAULT 'standard',
    dialect       TEXT,
    source        TEXT NOT NULL,
    licence       TEXT NOT NULL,
    pack_version  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS entries_category ON entries (category);
  `,
  // v2 — Phase 2: richer entries, search text, per-learner favourites
  `
  ALTER TABLE entries ADD COLUMN part_of_speech TEXT;
  ALTER TABLE entries ADD COLUMN example_kanuri TEXT;
  ALTER TABLE entries ADD COLUMN example_english TEXT;
  ALTER TABLE entries ADD COLUMN note TEXT;
  ALTER TABLE entries ADD COLUMN audio TEXT;
  ALTER TABLE entries ADD COLUMN search_text TEXT NOT NULL DEFAULT '';
  CREATE INDEX IF NOT EXISTS entries_kind ON entries (kind, category);
  CREATE TABLE IF NOT EXISTS favourites (
    profile_id  TEXT NOT NULL REFERENCES learner_profiles (id) ON DELETE CASCADE,
    entry_id    TEXT NOT NULL CHECK (length(entry_id) <= 64),
    created_at  INTEGER NOT NULL,
    PRIMARY KEY (profile_id, entry_id)
  );
  `,
  // v3 — Phase 3: learning progress, per learner, on the phone only
  `
  CREATE TABLE IF NOT EXISTS progress (
    profile_id  TEXT NOT NULL REFERENCES learner_profiles (id) ON DELETE CASCADE,
    entry_id    TEXT NOT NULL CHECK (length(entry_id) <= 64),
    box         INTEGER NOT NULL DEFAULT 0 CHECK (box BETWEEN 0 AND 6),
    due_day     TEXT NOT NULL CHECK (due_day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    correct     INTEGER NOT NULL DEFAULT 0,
    wrong       INTEGER NOT NULL DEFAULT 0,
    last_seen   INTEGER NOT NULL,
    PRIMARY KEY (profile_id, entry_id)
  );
  CREATE INDEX IF NOT EXISTS progress_due ON progress (profile_id, due_day);
  CREATE TABLE IF NOT EXISTS lesson_progress (
    profile_id   TEXT NOT NULL REFERENCES learner_profiles (id) ON DELETE CASCADE,
    lesson_id    TEXT NOT NULL CHECK (length(lesson_id) <= 80),
    stars        INTEGER NOT NULL CHECK (stars BETWEEN 0 AND 3),
    best_score   INTEGER NOT NULL,
    completed_at INTEGER NOT NULL,
    PRIMARY KEY (profile_id, lesson_id)
  );
  CREATE TABLE IF NOT EXISTS activity (
    profile_id  TEXT NOT NULL REFERENCES learner_profiles (id) ON DELETE CASCADE,
    day         TEXT NOT NULL CHECK (day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    xp          INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
    PRIMARY KEY (profile_id, day)
  );
  `,
  // v4 — Phase 4: stories (read-along) and reading progress
  `
  CREATE TABLE IF NOT EXISTS stories (
    id            TEXT PRIMARY KEY CHECK (length(id) <= 64),
    title_kanuri  TEXT NOT NULL,
    title_english TEXT NOT NULL,
    level         TEXT NOT NULL CHECK (level IN ('kids', 'all')),
    source        TEXT NOT NULL,
    licence       TEXT NOT NULL,
    pack_version  INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS story_lines (
    story_id  TEXT NOT NULL REFERENCES stories (id) ON DELETE CASCADE,
    n         INTEGER NOT NULL CHECK (n >= 1),
    kanuri    TEXT NOT NULL,
    english   TEXT NOT NULL,
    hausa     TEXT,
    audio     TEXT,
    PRIMARY KEY (story_id, n)
  );
  CREATE TABLE IF NOT EXISTS story_reads (
    profile_id  TEXT NOT NULL REFERENCES learner_profiles (id) ON DELETE CASCADE,
    story_id    TEXT NOT NULL CHECK (length(story_id) <= 64),
    last_line   INTEGER NOT NULL DEFAULT 1,
    finished_at INTEGER,
    PRIMARY KEY (profile_id, story_id)
  );
  `,
  // v5 — Phase 5: optional account sync (adults only). Remembers when a saved
  // word was removed, so the removal reaches the learner's other phones.
  `
  CREATE TABLE IF NOT EXISTS favourite_removals (
    profile_id  TEXT NOT NULL REFERENCES learner_profiles (id) ON DELETE CASCADE,
    entry_id    TEXT NOT NULL CHECK (length(entry_id) <= 64),
    removed_at  INTEGER NOT NULL,
    PRIMARY KEY (profile_id, entry_id)
  );
  `,
  // v6 — Phase 6: community recordings a learner chose to hide on this phone
  // (works without an account; reporting needs one).
  `
  CREATE TABLE IF NOT EXISTS hidden_clips (
    profile_id  TEXT NOT NULL REFERENCES learner_profiles (id) ON DELETE CASCADE,
    clip_id     TEXT NOT NULL CHECK (length(clip_id) <= 64),
    hidden_at   INTEGER NOT NULL,
    PRIMARY KEY (profile_id, clip_id)
  );
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

export async function migrate(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;
  while (current < MIGRATIONS.length) {
    const sql = MIGRATIONS.at(current) ?? '';
    await inTransaction(db, async (tx) => {
      await tx.execAsync(sql);
    });
    current += 1;
    // user_version can't take a bound parameter; `current` is a trusted integer.
    await db.execAsync(`PRAGMA user_version = ${Math.trunc(current)}`);
  }
}

export async function getSetting(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setSetting(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}
