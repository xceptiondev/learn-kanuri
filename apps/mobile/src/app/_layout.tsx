import '../global.css';

// Per-weight imports: importing the package index would bundle every weight (~11 MB).
import { NotoNaskhArabic_400Regular } from '@expo-google-fonts/noto-naskh-arabic/400Regular';
import { NotoSans_400Regular } from '@expo-google-fonts/noto-sans/400Regular';
import { NotoSans_600SemiBold } from '@expo-google-fonts/noto-sans/600SemiBold';
import { NotoSans_700Bold } from '@expo-google-fonts/noto-sans/700Bold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { AccountProvider } from '../account/AccountContext';
import { ensureBundledContent } from '../content/loader';
import { getSetting, migrate } from '../db/schema';
import i18n, { initI18n, pickLanguage } from '../i18n';
import { RootNavigator } from '../navigation/RootNavigator';
import { ProfileProvider, useProfiles } from '../profiles/ProfileContext';
import { useFreshStartAfterClose } from '../navigation/useExitOnBack';
import { AnimatedSplash } from '../ui/AnimatedSplash';
import { palettes, usePalette } from '../ui/theme';

void SplashScreen.preventAutoHideAsync();
initI18n(null);

async function initDatabase(db: SQLiteDatabase) {
  await migrate(db);
  await ensureBundledContent(db);
  const saved = await getSetting(db, 'ui_language');
  await i18n.changeLanguage(pickLanguage(saved, null));
}

/** Navigation theme follows the phone's light/dark setting and our palette. */
function useNavTheme() {
  const p = usePalette();
  const base = p.scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: { ...base.colors, background: p.bg, card: p.tabBar, text: p.text, border: p.border, primary: p.primary },
  };
}

function AppShell() {
  const { t } = useTranslation();
  const { ready } = useProfiles();
  const [splashDone, setSplashDone] = useState(false);
  const onDone = useCallback(() => setSplashDone(true), []);
  const replaySplash = useCallback(() => setSplashDone(false), []);
  useFreshStartAfterClose(replaySplash); // reopened after Back on Home → welcome screen again
  return (
    <View style={{ flex: 1, backgroundColor: palettes.dark.bg }}>
      <RootNavigator />
      {splashDone ? null : <AnimatedSplash ready={ready} tagline={t('splash.tagline')} onDone={onDone} />}
    </View>
  );
}

export default function RootLayout() {
  const navTheme = useNavTheme();
  const [fontsLoaded] = useFonts({ NotoSans_400Regular, NotoSans_600SemiBold, NotoSans_700Bold, NotoNaskhArabic_400Regular });

  useEffect(() => {
    // Hand over from Android's launch screen to the animated one (same background).
    if (fontsLoaded) void SplashScreen.hideAsync();
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <KeyboardProvider>
      <ThemeProvider value={navTheme}>
        <StatusBar style="light" />
        <SQLiteProvider databaseName="learn-kanuri.db" onInit={initDatabase}>
          <ProfileProvider>
            <AccountProvider>
              <AppShell />
            </AccountProvider>
          </ProfileProvider>
        </SQLiteProvider>
      </ThemeProvider>
    </KeyboardProvider>
  );
}
