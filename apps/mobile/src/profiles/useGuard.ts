import { type GateDestination, needsParentGate } from './guards';
import { useProfiles } from './ProfileContext';
import { isGateUnlocked } from './session';

/**
 * For screens a child must not open on their own (Settings, Profiles, adding
 * a learner). Returns the redirect target if the gate hasn't been passed.
 */
export function useGateRedirect(destination: GateDestination) {
  const { active } = useProfiles();
  if (needsParentGate(active, 'open_settings') && !isGateUnlocked()) {
    return { pathname: '/parent-gate' as const, params: { next: destination } };
  }
  return null;
}
