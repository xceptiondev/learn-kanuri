import { Tabs } from 'expo-router/js-tabs';
import { BookA, BookOpen, House, MessageCircle, UserRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { usePalette } from '../../ui/theme';

/** Teen and adult learners. Reachability is decided by the root navigator's guards. */
export default function MainLayout() {
  const { t } = useTranslation();
  const p = usePalette();

  return (
    <Tabs
      backBehavior="fullHistory" // Back retraces the tabs the user visited, in order; Home exits (useExitOnBack)
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: p.tabActive,
        tabBarInactiveTintColor: p.tabInactive,
        tabBarStyle: {
          backgroundColor: p.tabBar,
          borderTopColor: p.border,
          minHeight: 64,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontFamily: 'NotoSans_600SemiBold', fontSize: 12 },
        sceneStyle: { backgroundColor: p.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t('tabs.home'), tabBarIcon: ({ color, size }) => <House color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="learn"
        options={{ title: t('tabs.learn'), tabBarIcon: ({ color, size }) => <BookOpen color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="dictionary"
        options={{ title: t('tabs.dictionary'), tabBarIcon: ({ color, size }) => <BookA color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="phrases"
        options={{ title: t('tabs.phrases'), tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: t('tabs.profile'), tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} /> }}
      />
    </Tabs>
  );
}
