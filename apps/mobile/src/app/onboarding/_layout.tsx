import { Stack } from 'expo-router';

/**
 * Onboarding. Reachable only on first run or while a grown-up adds a learner
 * (RootNavigator guards); adding a learner starts from the Learners screen,
 * which a child profile can only open through the parent gate.
 */
export default function OnboardingLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
