import { Redirect } from 'expo-router';

import { homeRouteFor } from '../profiles/guards';
import { useProfiles } from '../profiles/ProfileContext';

/** Entry point: first run goes to onboarding, otherwise to the active learner's home. */
export default function Index() {
  const { ready, profiles, active } = useProfiles();
  if (!ready) return null;
  if (profiles.length === 0 || !active) return <Redirect href="/onboarding" />;
  return <Redirect href={homeRouteFor(active)} />;
}
