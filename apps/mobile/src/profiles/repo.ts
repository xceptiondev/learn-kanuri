import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { getSetting, setSetting } from '../db/schema';
import type { AgeBand } from './age';
import type { LearnerMode, LearnerProfile } from './types';

interface Row {
  id: string;
  nickname: string;
  avatar: string;
  age_band: AgeBand;
  mode: LearnerMode;
  created_at: number;
}

const toProfile = (r: Row): LearnerProfile => ({
  id: r.id,
  nickname: r.nickname,
  avatar: r.avatar,
  ageBand: r.age_band,
  mode: r.mode,
  createdAt: r.created_at,
});

export const MAX_PROFILES = 8;

export async function listProfiles(db: SQLiteDatabase): Promise<LearnerProfile[]> {
  const rows = await db.getAllAsync<Row>('SELECT * FROM learner_profiles ORDER BY created_at ASC');
  return rows.map(toProfile);
}

export async function createProfile(
  db: SQLiteDatabase,
  input: { nickname: string; avatar: string; ageBand: AgeBand; mode: LearnerMode },
): Promise<LearnerProfile> {
  const count = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM learner_profiles');
  if ((count?.n ?? 0) >= MAX_PROFILES) throw new Error('profile_limit');
  const profile: LearnerProfile = {
    id: Crypto.randomUUID(),
    nickname: input.nickname.trim().slice(0, 30),
    avatar: input.avatar,
    ageBand: input.ageBand,
    mode: input.mode,
    createdAt: Date.now(),
  };
  await db.runAsync(
    'INSERT INTO learner_profiles (id, nickname, avatar, age_band, mode, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    profile.id,
    profile.nickname,
    profile.avatar,
    profile.ageBand,
    profile.mode,
    profile.createdAt,
  );
  return profile;
}

export async function deleteProfile(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM learner_profiles WHERE id = ?', id);
  if ((await getSetting(db, 'active_profile_id')) === id) {
    await db.runAsync("DELETE FROM app_settings WHERE key = 'active_profile_id'");
  }
}

export async function getActiveProfileId(db: SQLiteDatabase): Promise<string | null> {
  return getSetting(db, 'active_profile_id');
}

export async function setActiveProfileId(db: SQLiteDatabase, id: string): Promise<void> {
  await setSetting(db, 'active_profile_id', id);
}
