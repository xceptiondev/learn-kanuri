import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';

import { allEntries, type Entry } from '../content/entries';
import type { LearnerProfile } from '../profiles/types';
import { buildCourse, nextLesson, openLessons, type UnitDef } from './course';
import { dayKey } from './days';
import { getStats, lessonStars, passedSet, type Stats } from './progress';

export interface LearningState {
  units: UnitDef[];
  entries: Map<string, Entry>;
  stars: Map<string, number>;
  open: Set<string>;
  next: ReturnType<typeof nextLesson>;
  stats: Stats | null;
}

/** The learner's course, progress and stats; refreshed whenever the screen comes into view. */
export function useLearning(profile: LearnerProfile | null): LearningState & { ready: boolean } {
  const db = useSQLiteContext();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [stars, setStars] = useState<Map<string, number>>(new Map());
  const [stats, setStats] = useState<Stats | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!profile) return;
      let alive = true;
      void (async () => {
        const [list, s, st] = await Promise.all([allEntries(db), lessonStars(db, profile.id), getStats(db, profile.id, dayKey())]);
        if (!alive) return;
        setEntries(list);
        setStars(s);
        setStats(st);
      })();
      return () => {
        alive = false;
      };
    }, [db, profile]),
  );

  return useMemo(() => {
    const list = entries ?? [];
    const units = profile ? buildCourse(list, profile.mode) : [];
    const passed = passedSet(stars);
    return {
      ready: entries !== null,
      units,
      entries: new Map(list.map((e) => [e.id, e])),
      stars,
      open: openLessons(units, passed),
      next: nextLesson(units, passed),
      stats,
    };
  }, [entries, stars, stats, profile]);
}
