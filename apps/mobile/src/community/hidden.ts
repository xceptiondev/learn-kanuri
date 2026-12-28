import type { SQLiteDatabase } from 'expo-sqlite';

type Db = Pick<SQLiteDatabase, 'getAllAsync' | 'runAsync'>;

/** Community recordings this learner hid on this phone. */
export async function hiddenClipIds(db: Db, profileId: string): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ clip_id: string }>('SELECT clip_id FROM hidden_clips WHERE profile_id = ?', profileId);
  return new Set(rows.map((r) => r.clip_id));
}

export async function hideClip(db: Db, profileId: string, clipId: string, now = Date.now()): Promise<void> {
  await db.runAsync(
    'INSERT INTO hidden_clips (profile_id, clip_id, hidden_at) VALUES (?, ?, ?) ON CONFLICT (profile_id, clip_id) DO NOTHING',
    profileId,
    clipId.slice(0, 64),
    now,
  );
}
