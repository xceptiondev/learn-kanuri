import { Stack } from 'expo-router';

import { routeGuards } from '../profiles/guards';
import { useProfiles } from '../profiles/ProfileContext';
import { usePalette } from '../ui/theme';

/**
 * The app's top-level screens, each behind a guard (Expo Router protected routes).
 * - First run (or "add a learner"): only onboarding is reachable.
 * - Kids profile: only the Kids area and shared screens.
 * - Teen/adult profile: only the main tabs and shared screens.
 * When a guard flips, the screens it hides leave the history, so the Android
 * Back button on a home screen exits the app instead of revisiting setup.
 */
export function RootNavigator() {
  const state = useProfiles();
  const palette = usePalette();
  if (!state.ready) return null;
  const g = routeGuards(state);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: palette.bg },
        headerTintColor: palette.text,
        headerTitleStyle: { fontFamily: 'NotoSans_600SemiBold' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: palette.bg },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Protected guard={g.onboarding}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={g.main}>
        <Stack.Screen name="(main)" />
        <Stack.Screen name="account" />
        <Stack.Screen name="record/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={g.kids}>
        <Stack.Screen name="kids" />
      </Stack.Protected>
      <Stack.Protected guard={g.shared}>
        <Stack.Screen name="profiles" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="entry/[id]" />
        <Stack.Screen name="lesson/[id]" />
        <Stack.Screen name="review" />
        <Stack.Screen name="stories" />
        <Stack.Screen name="story/[id]" />
        <Stack.Screen name="proverbs" />
        <Stack.Screen name="script-test" />
        <Stack.Screen name="parent-gate" options={{ presentation: 'modal' }} />
      </Stack.Protected>
    </Stack>
  );
}
