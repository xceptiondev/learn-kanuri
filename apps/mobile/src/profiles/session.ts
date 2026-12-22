import type { AgeBand } from './age';

/**
 * Short-lived, in-memory state. Nothing here is persisted.
 *
 * - Gate unlock: passing the parent gate opens guarded screens for 2 minutes,
 *   then a child profile is locked again. Restarting the app also locks it.
 * - Onboarding draft: the age band chosen on the age screen is kept here,
 *   never in route params, so a deep link can't skip the age screen
 *   (e.g. ".../onboarding/mode?band=adult").
 */
export const UNLOCK_MS = 2 * 60_000;

let unlockedUntil = 0;

export function unlockGate(now: number = Date.now()): void {
  unlockedUntil = now + UNLOCK_MS;
}

export function isGateUnlocked(now: number = Date.now()): boolean {
  return now < unlockedUntil;
}

export function lockGate(): void {
  unlockedUntil = 0;
}

export interface OnboardingDraft {
  band?: AgeBand;
  nickname?: string;
  avatar?: string;
}

let draft: OnboardingDraft = {};

export const onboardingDraft = {
  get: (): OnboardingDraft => ({ ...draft }),
  set: (patch: OnboardingDraft) => {
    draft = { ...draft, ...patch };
  },
  clear: () => {
    draft = {};
  },
};
