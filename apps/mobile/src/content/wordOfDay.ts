import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

export interface EntryRow {
  id: string;
  kind: string;
  kanuri: string;
  kanuri_ajami: string | null;
  english: string;
  hausa: string | null;
  category: string | null;
  audio: string | null;
}

/** Same word for everyone on a given local day; changes at midnight. */
export function dayIndex(date: Date, count: number): number {
  if (count <= 0) return -1;
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return ((day % count) + count) % count;
}

export function useWordOfDay(): { loading: boolean; entry: EntryRow | null } {
  const db = useSQLiteContext();
  const [state, setState] = useState<{ loading: boolean; entry: EntryRow | null }>({ loading: true, entry: null });
  useEffect(() => {
    let alive = true;
    (async () => {
      const count = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM entries'))?.n ?? 0;
      const idx = dayIndex(new Date(), count);
      const entry =
        idx < 0 ? null : await db.getFirstAsync<EntryRow>('SELECT * FROM entries ORDER BY id LIMIT 1 OFFSET ?', idx);
      if (alive) setState({ loading: false, entry });
    })();
    return () => {
      alive = false;
    };
  }, [db]);
  return state;
}
