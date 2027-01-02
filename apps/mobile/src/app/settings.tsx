import Constants from 'expo-constants';
import { Redirect, router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Check, FileText, Info, Languages, ShieldCheck, Trash2, Type, Users } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { setSetting } from '../db/schema';
import { SUPPORTED_LANGUAGES, type UiLanguage } from '../i18n';
import { openLegal } from '../legal/links';
import { useGateRedirect } from '../profiles/useGuard';
import { ReminderSettings } from '../reminders/ReminderSettings';
import { AppText, Card, ListGroup, ListRow, PageHero, Screen, SectionTitle } from '../ui/components';
import { usePalette } from '../ui/theme';

const LANGUAGE_NAMES: Record<UiLanguage, string> = { en: 'English', ha: 'Hausa' };

export default function Settings() {
  const { t, i18n } = useTranslation();
  const db = useSQLiteContext();
  const p = usePalette();
  const redirect = useGateRedirect('/settings');
  if (redirect) return <Redirect href={redirect} />;

  const setLanguage = async (lng: UiLanguage) => {
    await setSetting(db, 'ui_language', lng);
    await i18n.changeLanguage(lng);
  };

  return (
    <Screen hero={<PageHero title={t('settings.title')} onBack={() => router.back()} backLabel={t('common.back')} />}>
      <SectionTitle>{t('settings.language')}</SectionTitle>
      <ListGroup>
        {SUPPORTED_LANGUAGES.map((lng, i) => (
          <View key={lng}>
            {i > 0 ? <View className="mx-4 h-px bg-sand-200 dark:bg-indigo-700" /> : null}
            <ListRow
              icon={Languages}
              tone={i18n.language === lng ? 'gold' : 'indigo'}
              // eslint-disable-next-line security/detect-object-injection -- `lng` comes from SUPPORTED_LANGUAGES
              title={LANGUAGE_NAMES[lng]}
              onPress={() => void setLanguage(lng)}
              trailing={i18n.language === lng ? <Check size={22} color={p.accent} /> : <View />}
            />
          </View>
        ))}
      </ListGroup>

      <SectionTitle>{t('profile.settingsSection')}</SectionTitle>
      <ListGroup>
        <ListRow icon={Users} tone="green" title={t('settings.profiles')} onPress={() => router.push('/profiles')} />
        <View className="mx-4 h-px bg-sand-200 dark:bg-indigo-700" />
        <ListRow icon={Type} title={t('settings.scriptTest')} subtitle={t('settings.scriptTestSub')} onPress={() => router.push('/script-test')} />
      </ListGroup>

      <SectionTitle>{t('reminder.section')}</SectionTitle>
      <ReminderSettings />

      <SectionTitle>{t('settings.about')}</SectionTitle>
      <Card>
        <View className="flex-row items-center gap-3">
          <ShieldCheck size={22} color={p.accent} />
          <AppText variant="heading" className="text-lg">
            {t('settings.privacyTitle')}
          </AppText>
        </View>
        <AppText variant="muted">{t('settings.privacy')}</AppText>
      </Card>
      <ListGroup>
        <ListRow testID="open-privacy" icon={ShieldCheck} title={t('legal.privacy')} subtitle={t('legal.opensBrowser')} onPress={() => void openLegal('privacy')} />
        <View className="mx-4 h-px bg-sand-200 dark:bg-indigo-700" />
        <ListRow testID="open-terms" icon={FileText} title={t('legal.terms')} subtitle={t('legal.opensBrowser')} onPress={() => void openLegal('terms')} />
        <View className="mx-4 h-px bg-sand-200 dark:bg-indigo-700" />
        <ListRow
          testID="open-delete-info"
          icon={Trash2}
          tone="clay"
          title={t('legal.deleteInfo')}
          subtitle={t('legal.opensBrowser')}
          onPress={() => void openLegal('delete-account')}
        />
      </ListGroup>
      <View className="flex-row items-center justify-center gap-2">
        <Info size={14} color={p.textMuted} />
        <AppText variant="small">{t('settings.version', { version: Constants.expoConfig?.version ?? '' })}</AppText>
      </View>
    </Screen>
  );
}
