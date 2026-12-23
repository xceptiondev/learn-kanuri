import { router } from 'expo-router';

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

/** Which area a profile lands in: the Kids area or the main tabs (home tab is "/"). */
export function homeRouteFor(profile: LearnerProfile): '/kids' | '/' {
  return profile.mode === 'kids' ? '/kids' : '/';
}

/**
 * Which parts of the app are reachable (Expo Router protected routes).
 * When a guard turns false its screens are removed from history, so finishing
 * onboarding leaves nothing behind the home screen and Back exits the app.
 */
export interface RouteGuards {
  onboarding: boolean;
  kids: boolean;
  main: boolean;
  shared: boolean;
}

export function routeGuards(state: { needsOnboarding: boolean; active: LearnerProfile | null }): RouteGuards {
  const hasLearner = state.active !== null;
  const isKids = state.active?.mode === 'kids';
  return {
    // First run, or a grown-up adding another learner (the home screen stays
    // underneath so Back returns to it).
    onboarding: state.needsOnboarding,
    kids: hasLearner && isKids,
    main: hasLearner && !isKids,
    shared: hasLearner,
  };
}

/** After creating or switching a learner: clear the stack and land on their home. */
export function goHome(profile: LearnerProfile): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace(homeRouteFor(profile));
}

/**
 * Deep-link / redirect allow-list (SPEC §6.7). The parent gate's `next`
 * parameter can only send the user to one of these internal routes.
 */
export const GATE_DESTINATIONS = ['/profiles', '/settings'] as const;
export type GateDestination = (typeof GATE_DESTINATIONS)[number];

export function safeGateDestination(next: unknown): GateDestination | null {
  if (typeof next !== 'string') return null;
  return (GATE_DESTINATIONS as readonly string[]).includes(next) ? (next as GateDestination) : null;
}
