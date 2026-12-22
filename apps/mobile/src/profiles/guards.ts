import { isMinor } from './age';
import type { LearnerProfile } from './types';

/**
 * Shared-phone rules (SPEC §3, §12).
 * Anything that lets someone leave a child's space needs the parent gate:
 * switching profile, adding a profile, opening Settings, or deleting a profile.
 * An adult profile is already "the grown-up", so no gate is shown there.
 */
export type GuardedAction = 'switch_profile' | 'add_profile' | 'open_settings' | 'delete_profile';

export function needsParentGate(active: LearnerProfile | null, _action: GuardedAction): boolean {
  if (active === null) return false; // first-run onboarding, no child space to protect yet
  return isMinor(active.ageBand);
}

/** Which tab group a profile lands in. */
export function homeRouteFor(profile: LearnerProfile): '/(kids)' | '/(main)' {
  return profile.mode === 'kids' ? '/(kids)' : '/(main)';
}

/**
 * Deep-link / redirect allow-list (SPEC §6.7). The parent gate's `next`
 * parameter can only send the user to one of these internal routes.
 */
export const GATE_DESTINATIONS = ['/profiles', '/settings', '/onboarding/age'] as const;
export type GateDestination = (typeof GATE_DESTINATIONS)[number];

export function safeGateDestination(next: unknown): GateDestination | null {
  if (typeof next !== 'string') return null;
  return (GATE_DESTINATIONS as readonly string[]).includes(next) ? (next as GateDestination) : null;
}
