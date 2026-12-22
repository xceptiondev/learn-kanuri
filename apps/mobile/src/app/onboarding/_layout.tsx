import { Redirect, Stack } from 'expo-router';
import { useState } from 'react';

import { needsParentGate } from '../../profiles/guards';
import { useProfiles } from '../../profiles/ProfileContext';
import { isGateUnlocked } from '../../profiles/session';

/**
 * First run: open to anyone. Adding another learner later: a child profile
 * must pass the parent gate first. Checked once on entry so the gate's
 * 2-minute window can't expire halfway through the flow.
 */
export default function OnboardingLayout() {
  const { profiles, active } = useProfiles();
  const [blocked] = useState(() => profiles.length > 0 && needsParentGate(active, 'add_profile') && !isGateUnlocked());
  if (blocked) return <Redirect href={{ pathname: '/parent-gate', params: { next: '/onboarding/age' } }} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
