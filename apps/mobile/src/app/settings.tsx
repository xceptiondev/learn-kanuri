import { Redirect, router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { setSetting } from '../db/schema';
import { SUPPORTED_LANGUAGES, type UiLanguage } from '../i18n';
import { useGateRedirect } from '../profiles/useGuard';
import { AppText, Button, Card, Screen } from '../ui/components';

const LANGUAGE_NAMES: Record<UiLanguage, string> = { en: 'English', ha: 'Hausa' };

export default function Settings() {
  const { t, i18n } = useTranslation();
  const db = useSQLiteContext();
  const redirect = useGateRedirect('/settings');
  if (redirect) return <Redirect href={redirect} />;

  const setLanguage = async (lng: UiLanguage) => {
    await setSetting(db, 'ui_language', lng);
    await i18n.changeLanguage(lng);
  };

  return (
    <Screen>
      <AppText variant="title">{t('settings.title')}</AppText>
      <AppText variant="heading">{t('settings.language')}</AppText>
      <View className="flex-row gap-3" accessibilityRole="radiogroup">
        {SUPPORTED_LANGUAGES.map((lng) => (
          <View key={lng} className="flex-1">
            <Button
              tone={i18n.language === lng ? 'primary' : 'secondary'}
              // eslint-disable-next-line security/detect-object-injection -- `lng` comes from SUPPORTED_LANGUAGES
              label={LANGUAGE_NAMES[lng]}
              onPress={() => void setLanguage(lng)}
            />
          </View>
        ))}
      </View>
      <Button tone="secondary" label={t('settings.profiles')} onPress={() => router.push('/profiles')} />
      <Button tone="secondary" label={t('settings.scriptTest')} onPress={() => router.push('/script-test')} />
      <Card>
        <AppText variant="heading">{t('settings.about')}</AppText>
        <AppText variant="muted">{t('settings.privacy')}</AppText>
      </Card>
    </Screen>
  );
}
