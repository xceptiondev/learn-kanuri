import type { AgeBand } from './age';

/** What the learner sees. Kids and teens get a fixed mode; adults choose. */
export type LearnerMode = 'kids' | 'teen' | 'newcomer' | 'reader';

export interface LearnerProfile {
  id: string;
  /** Nickname only, stays on this device. Optional; a default is used if empty. */
  nickname: string;
  avatar: string;
  ageBand: AgeBand;
  mode: LearnerMode;
  createdAt: number;
}

export function modeForBand(band: AgeBand, adultChoice?: 'newcomer' | 'reader'): LearnerMode {
  if (band === 'kids') return 'kids';
  if (band === 'teen') return 'teen';
  return adultChoice ?? 'newcomer';
}

export const AVATARS = ['sun', 'moon', 'star', 'camel', 'drum', 'tree', 'fish', 'bird'] as const;
export type Avatar = (typeof AVATARS)[number];
