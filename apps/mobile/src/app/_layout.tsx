import '../global.css';

// Per-weight imports: importing the package index would bundle every weight (~11 MB).
import { NotoNaskhArabic_400Regular } from '@expo-google-fonts/noto-naskh-arabic/400Regular';
import { NotoSans_400Regular } from '@expo-google-fonts/noto-sans/400Regular';
import { NotoSans_600SemiBold } from '@expo-google-fonts/noto-sans/600SemiBold';
import { NotoSans_700Bold } from '@expo-google-fonts/noto-sans/700Bold';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { ensureBundledContent } from '../content/loader';
import { getSetting, migrate } from '../db/schema';
import i18n, { initI18n, pickLanguage } from '../i18n';
import { ProfileProvider } from '../profiles/ProfileContext';
import { colors } from '../ui/theme';

void SplashScreen.preventAutoHideAsync();
initI18n(null);

async function initDatabase(db: SQLiteDatabase) {
  await migrate(db);
  await ensureBundledContent(db);
  const saved = await getSetting(db, 'ui_language');
  await i18n.changeLanguage(pickLanguage(saved, null));
}

export default function RootLayout() {
  const scheme = useColorScheme();
  const [fontsLoaded] = useFonts({ NotoSans_400Regular, NotoSans_600SemiBold, NotoSans_700Bold, NotoNaskhArabic_400Regular });

  useEffect(() => {
    if (fontsLoaded) void SplashScreen.hideAsync();
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SQLiteProvider databaseName="learn-kanuri.db" onInit={initDatabase}>
        <ProfileProvider>
          <Stack
            screenOptions={{
              headerShown: false,
              headerStyle: { backgroundColor: colors.sand50 },
              headerTintColor: colors.indigo700,
              headerShadowVisible: false,
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="(kids)" />
            <Stack.Screen name="(main)" />
            <Stack.Screen name="profiles" options={{ headerShown: true, title: '' }} />
            <Stack.Screen name="settings" options={{ headerShown: true, title: '' }} />
            <Stack.Screen name="script-test" options={{ headerShown: true, title: '' }} />
            <Stack.Screen name="parent-gate" options={{ presentation: 'modal' }} />
          </Stack>
        </ProfileProvider>
      </SQLiteProvider>
    </ThemeProvider>
  );
}
