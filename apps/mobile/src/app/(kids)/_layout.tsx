import { Redirect, Stack } from 'expo-router';

import { useProfiles } from '../../profiles/ProfileContext';

/** Only the Kids profile can be here; any other route in (e.g. a deep link) is sent back to the start. */
export default function KidsLayout() {
  const { ready, active } = useProfiles();
  if (!ready) return null;
  if (!active || active.mode !== 'kids') return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
