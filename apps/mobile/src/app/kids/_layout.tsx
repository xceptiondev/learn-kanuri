import { Stack } from 'expo-router';

/** Kids area. Only reachable for a Kids profile (see RootNavigator guards). */
export default function KidsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
