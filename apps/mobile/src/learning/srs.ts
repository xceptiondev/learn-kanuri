import { addDays } from './days';

/**
 * Spaced review with Leitner boxes. A right answer moves a word up a box and
 * further into the future; a wrong one sends it back to box 0 (due today).
 * Box:      0  1  2  3  4   5   6
 * Days:     0  1  2  4  7  15  30
 */
export const INTERVAL_DAYS = [0, 1, 2, 4, 7, 15, 30] as const;
export const MAX_BOX = INTERVAL_DAYS.length - 1;
/** A word counts as "learned" once it has been answered right at least once. */
export const LEARNED_BOX = 1;

export function nextBox(box: number, correct: boolean): number {
  return correct ? Math.min(box + 1, MAX_BOX) : 0;
}

export function dueAfter(today: string, box: number): string {
  return addDays(today, INTERVAL_DAYS[Math.max(0, Math.min(box, MAX_BOX))] ?? 0);
}
