import type { SQLiteDatabase } from 'expo-sqlite';

type Db = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync' | 'runAsync'>;

export interface Story {
  id: string;
  title_kanuri: string;
  title_english: string;
  level: 'kids' | 'all';
  line_count: number;
}

export interface StoryLine {
  n: number;
  kanuri: string;
  english: string;
  hausa: string | null;
  audio: string | null;
}

export interface StoryWithProgress extends Story {
  last_line: number | null;
  finished: boolean;
}

/** Stories for a learner, with where they stopped. Children see kids stories only. */
export async function listStories(db: Db, profileId: string | null, kidsOnly: boolean): Promise<StoryWithProgress[]> {
  const rows = await db.getAllAsync<Story & { last_line: number | null; finished_at: number | null }>(
    `SELECT s.id, s.title_kanuri, s.title_english, s.level,
            (SELECT COUNT(*) FROM story_lines l WHERE l.story_id = s.id) AS line_count,
            r.last_line, r.finished_at
       FROM stories s LEFT JOIN story_reads r ON r.story_id = s.id AND r.profile_id = ?
      WHERE (? = 0 OR s.level = 'kids')
      ORDER BY s.id`,
    profileId ?? '',
    kidsOnly ? 1 : 0,
  );
  return rows.map(({ finished_at, ...r }) => ({ ...r, finished: finished_at !== null }));
}

export async function getStory(db: Db, id: string): Promise<{ story: Story; lines: StoryLine[] } | null> {
  const story = await db.getFirstAsync<Story>(
    `SELECT s.id, s.title_kanuri, s.title_english, s.level,
            (SELECT COUNT(*) FROM story_lines l WHERE l.story_id = s.id) AS line_count
       FROM stories s WHERE s.id = ?`,
    id,
  );
  if (!story) return null;
  const lines = await db.getAllAsync<StoryLine>('SELECT n, kanuri, english, hausa, audio FROM story_lines WHERE story_id = ? ORDER BY n', id);
  return { story, lines };
}

/** Remembers the line a learner reached; marks the story finished at the last line. */
export async function saveReading(db: Db, profileId: string, storyId: string, line: number, lineCount: number, now = Date.now()): Promise<void> {
  const finished = line >= lineCount ? now : null;
  await db.runAsync(
    `INSERT INTO story_reads (profile_id, story_id, last_line, finished_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (profile_id, story_id) DO UPDATE SET
       last_line = excluded.last_line,
       finished_at = COALESCE(story_reads.finished_at, excluded.finished_at)`,
    profileId,
    storyId,
    Math.max(1, Math.min(line, lineCount)),
    finished,
  );
}

export async function storiesFinished(db: Db, profileId: string): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM story_reads WHERE profile_id = ? AND finished_at IS NOT NULL', profileId);
  return row?.n ?? 0;
}
