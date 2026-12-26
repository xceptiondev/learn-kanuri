import { addDays } from './days';

export const XP_PER_CORRECT = 10;
export const XP_LESSON_BONUS = 20;

/** Stars for a lesson: 3 = all right, 2 = 80%+, 1 = 60%+ (passed), 0 = try again. */
export function starsFor(score: number, total: number): number {
  if (total <= 0) return 0;
  const r = score / total;
  return r === 1 ? 3 : r >= 0.8 ? 2 : r >= 0.6 ? 1 : 0;
}
export const PASS_STARS = 1;

/**
 * Days in a row with any learning, counting back from today — or from
 * yesterday, so a streak is not lost before the learner has had a chance today.
 */
export function streakFrom(activeDays: ReadonlySet<string>, today: string): number {
  let day = activeDays.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (activeDays.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** XP needed to reach each level (level 1 starts at 0). */
export const LEVEL_XP = [0, 50, 150, 300, 500, 800, 1200, 1700, 2300, 3000] as const;

export function levelFor(xp: number): { level: number; current: number; next: number | null } {
  let level = 1;
  LEVEL_XP.forEach((need, i) => {
    if (xp >= need) level = i + 1;
  });
  // Past the table: a level every 800 XP.
  const last = LEVEL_XP.at(-1)!;
  if (xp >= last) {
    const extra = Math.floor((xp - last) / 800);
    return { level: LEVEL_XP.length + extra, current: last + extra * 800, next: last + (extra + 1) * 800 };
  }
  return { level, current: LEVEL_XP.at(level - 1)!, next: LEVEL_XP.at(level) ?? null };
}

export type BadgeId = 'firstLesson' | 'firstStory' | 'streak3' | 'streak7' | 'words25' | 'words100' | 'xp500';

export interface BadgeFacts {
  lessonsDone: number;
  bestStreak: number;
  wordsLearned: number;
  xp: number;
  storiesFinished: number;
}

export const BADGES: { id: BadgeId; earned: (f: BadgeFacts) => boolean }[] = [
  { id: 'firstLesson', earned: (f) => f.lessonsDone >= 1 },
  { id: 'firstStory', earned: (f) => f.storiesFinished >= 1 },
  { id: 'streak3', earned: (f) => f.bestStreak >= 3 },
  { id: 'streak7', earned: (f) => f.bestStreak >= 7 },
  { id: 'words25', earned: (f) => f.wordsLearned >= 25 },
  { id: 'words100', earned: (f) => f.wordsLearned >= 100 },
  { id: 'xp500', earned: (f) => f.xp >= 500 },
];

/** Longest run of consecutive days ever. */
export function bestStreak(activeDays: readonly string[]): number {
  const sorted = [...new Set(activeDays)].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}
