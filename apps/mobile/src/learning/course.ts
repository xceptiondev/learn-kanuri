import { CATEGORIES } from '../content/categories';
import type { Entry } from '../content/entries';
import type { LearnerMode } from '../profiles/types';

export interface LessonDef {
  id: string;
  category: string;
  /** 1-based number within its unit. */
  number: number;
  entryIds: string[];
}

export interface UnitDef {
  category: string;
  lessons: LessonDef[];
}

export const LESSON_SIZE = 5;
const MIN_LESSON = 3;

/**
 * The course is built from whatever approved content the phone has: one unit
 * per category (in the template's order), lessons of up to five items.
 * Children get words only; everyone else gets words, then phrases.
 */
export function buildCourse(entries: readonly Entry[], mode: LearnerMode): UnitDef[] {
  const usable = entries.filter((e) => (mode === 'kids' ? e.kind === 'word' : e.kind === 'word' || e.kind === 'phrase'));
  const byCategory = new Map<string, Entry[]>();
  for (const e of usable) {
    const c = e.category ?? 'other';
    byCategory.set(c, [...(byCategory.get(c) ?? []), e]);
  }
  const rank = (c: string) => {
    const i = CATEGORIES.indexOf(c);
    return i < 0 ? CATEGORIES.length : i;
  };
  const units: UnitDef[] = [];
  for (const [category, list] of [...byCategory.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]))) {
    const ordered = [...list].sort((a, b) => (a.kind === b.kind ? a.id.localeCompare(b.id) : a.kind === 'word' ? -1 : 1));
    const chunks: Entry[][] = [];
    for (let i = 0; i < ordered.length; i += LESSON_SIZE) chunks.push(ordered.slice(i, i + LESSON_SIZE));
    const last = chunks.at(-1);
    if (chunks.length > 1 && last && last.length < MIN_LESSON) {
      chunks.pop();
      chunks[chunks.length - 1] = [...chunks[chunks.length - 1]!, ...last];
    }
    units.push({
      category,
      lessons: chunks.map((c, i) => ({ id: `${category}-${i + 1}`, category, number: i + 1, entryIds: c.map((e) => e.id) })),
    });
  }
  return units;
}

/** Lessons in course order. */
export function allLessons(units: readonly UnitDef[]): LessonDef[] {
  return units.flatMap((u) => u.lessons);
}

/**
 * The first lesson is open; each next one opens once the one before it is
 * passed. Returns the ids of open lessons.
 */
export function openLessons(units: readonly UnitDef[], passed: ReadonlySet<string>): Set<string> {
  const open = new Set<string>();
  let previousPassed = true;
  for (const l of allLessons(units)) {
    if (previousPassed) open.add(l.id);
    previousPassed = passed.has(l.id);
  }
  return open;
}

/** The lesson to suggest next: the first open one not yet passed. */
export function nextLesson(units: readonly UnitDef[], passed: ReadonlySet<string>): LessonDef | null {
  const open = openLessons(units, passed);
  return allLessons(units).find((l) => open.has(l.id) && !passed.has(l.id)) ?? null;
}
