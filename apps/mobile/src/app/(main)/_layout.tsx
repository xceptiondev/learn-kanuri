import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';

import { useProfiles } from '../../profiles/ProfileContext';
import { colors } from '../../ui/theme';

/** Teen and adult learners. A Kids profile is never allowed in here. */
export default function MainLayout() {
  const { t } = useTranslation();
  const { ready, active } = useProfiles();
  if (!ready) return null;
  if (!active || active.mode === 'kids') return <Redirect href="/" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.indigo700,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { backgroundColor: colors.sand50, minHeight: 56 },
        tabBarLabelStyle: { fontFamily: 'NotoSans_600SemiBold', fontSize: 13 },
        tabBarIconStyle: { display: 'none' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="learn" options={{ title: t('tabs.learn') }} />
      <Tabs.Screen name="dictionary" options={{ title: t('tabs.dictionary') }} />
      <Tabs.Screen name="phrases" options={{ title: t('tabs.phrases') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}
