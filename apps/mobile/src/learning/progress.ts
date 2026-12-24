import type { SQLiteDatabase } from 'expo-sqlite';

import { type Entry } from '../content/entries';
import { BADGES, type BadgeId, bestStreak, levelFor, PASS_STARS, starsFor, streakFrom, XP_LESSON_BONUS, XP_PER_CORRECT } from './rewards';
import { dueAfter, LEARNED_BOX, nextBox } from './srs';

type Db = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync' | 'runAsync'>;

/** Records one answer and reschedules the word. Returns XP earned for it. */
export async function recordAnswer(db: Db, profileId: string, entryId: string, correct: boolean, today: string, now = Date.now()): Promise<number> {
  const row = await db.getFirstAsync<{ box: number }>('SELECT box FROM progress WHERE profile_id = ? AND entry_id = ?', profileId, entryId);
  const box = nextBox(row?.box ?? 0, correct);
  await db.runAsync(
    `INSERT INTO progress (profile_id, entry_id, box, due_day, correct, wrong, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (profile_id, entry_id) DO UPDATE SET
       box = excluded.box, due_day = excluded.due_day,
       correct = progress.correct + excluded.correct, wrong = progress.wrong + excluded.wrong, last_seen = excluded.last_seen`,
    profileId,
    entryId,
    box,
    dueAfter(today, box),
    correct ? 1 : 0,
    correct ? 0 : 1,
    now,
  );
  const xp = correct ? XP_PER_CORRECT : 0;
  await addXp(db, profileId, today, xp);
  return xp;
}

/** Marks today as a learning day (for the streak) and adds XP. */
export async function addXp(db: Db, profileId: string, today: string, xp: number): Promise<void> {
  await db.runAsync(
    'INSERT INTO activity (profile_id, day, xp) VALUES (?, ?, ?) ON CONFLICT (profile_id, day) DO UPDATE SET xp = activity.xp + excluded.xp',
    profileId,
    today,
    Math.max(0, Math.round(xp)),
  );
}

export interface LessonResult {
  stars: number;
  passed: boolean;
  bonusXp: number;
}

/** Saves a finished lesson; keeps the best result. The bonus is given only for a pass. */
export async function completeLesson(
  db: Db,
  profileId: string,
  lessonId: string,
  score: number,
  total: number,
  today: string,
  now = Date.now(),
): Promise<LessonResult> {
  const stars = starsFor(score, total);
  const passed = stars >= PASS_STARS;
  await db.runAsync(
    `INSERT INTO lesson_progress (profile_id, lesson_id, stars, best_score, completed_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (profile_id, lesson_id) DO UPDATE SET
       stars = max(lesson_progress.stars, excluded.stars),
       best_score = max(lesson_progress.best_score, excluded.best_score),
       completed_at = excluded.completed_at`,
    profileId,
    lessonId,
    stars,
    score,
    now,
  );
  const bonusXp = passed ? XP_LESSON_BONUS : 0;
  await addXp(db, profileId, today, bonusXp);
  return { stars, passed, bonusXp };
}

/** Stars per lesson for this learner (0 = tried, not passed). */
export async function lessonStars(db: Db, profileId: string): Promise<Map<string, number>> {
  const rows = await db.getAllAsync<{ lesson_id: string; stars: number }>(
    'SELECT lesson_id, stars FROM lesson_progress WHERE profile_id = ?',
    profileId,
  );
  return new Map(rows.map((r) => [r.lesson_id, r.stars]));
}

export function passedSet(stars: ReadonlyMap<string, number>): Set<string> {
  return new Set([...stars].filter(([, s]) => s >= PASS_STARS).map(([id]) => id));
}

/** Words due for review today (only entries still in the content). */
export async function dueEntries(db: Db, profileId: string, today: string, limit = 10): Promise<Entry[]> {
  return db.getAllAsync<Entry>(
    `SELECT e.id, e.kind, e.kanuri, e.kanuri_ajami, e.english, e.hausa, e.category, e.part_of_speech,
            e.example_kanuri, e.example_english, e.note, e.audio, e.dialect
       FROM progress p JOIN entries e ON e.id = p.entry_id
      WHERE p.profile_id = ? AND p.due_day <= ?
      ORDER BY p.box, p.due_day, p.last_seen LIMIT ?`,
    profileId,
    today,
    limit,
  );
}

export interface Stats {
  xp: number;
  todayXp: number;
  streak: number;
  level: number;
  levelStart: number;
  nextLevel: number | null;
  wordsLearned: number;
  due: number;
  lessonsDone: number;
  badges: BadgeId[];
}

export async function getStats(db: Db, profileId: string, today: string): Promise<Stats> {
  const days = await db.getAllAsync<{ day: string; xp: number }>('SELECT day, xp FROM activity WHERE profile_id = ?', profileId);
  const xp = days.reduce((s, d) => s + d.xp, 0);
  const counts = await db.getFirstAsync<{ learned: number; due: number }>(
    `SELECT COALESCE(SUM(p.box >= ?), 0) AS learned, COALESCE(SUM(p.due_day <= ?), 0) AS due
       FROM progress p JOIN entries e ON e.id = p.entry_id WHERE p.profile_id = ?`,
    LEARNED_BOX,
    today,
    profileId,
  );
  const done = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM lesson_progress WHERE profile_id = ? AND stars >= ?',
    profileId,
    PASS_STARS,
  );
  const stories = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM story_reads WHERE profile_id = ? AND finished_at IS NOT NULL',
    profileId,
  );
  const dayList = days.filter((d) => d.xp > 0).map((d) => d.day);
  const streak = streakFrom(new Set(dayList), today);
  const lvl = levelFor(xp);
  const facts = {
    lessonsDone: done?.n ?? 0,
    bestStreak: Math.max(bestStreak(dayList), streak),
    wordsLearned: counts?.learned ?? 0,
    xp,
    storiesFinished: stories?.n ?? 0,
  };
  return {
    xp,
    todayXp: days.find((d) => d.day === today)?.xp ?? 0,
    streak,
    level: lvl.level,
    levelStart: lvl.current,
    nextLevel: lvl.next,
    wordsLearned: facts.wordsLearned,
    due: counts?.due ?? 0,
    lessonsDone: facts.lessonsDone,
    badges: BADGES.filter((b) => b.earned(facts)).map((b) => b.id),
  };
}
