import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Cloud, Settings, Star, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useAccount } from '../../account/AccountContext';
import { savedCount } from '../../content/entries';
import { useLearning } from '../../learning/useLearning';
import { needsParentGate } from '../../profiles/guards';
import { useProfiles } from '../../profiles/ProfileContext';
import { avatarGlyph } from '../../ui/avatar';
import { AppText, Hero, ListGroup, ListRow, Screen, SectionTitle } from '../../ui/components';
import { Badges } from '../../ui/learning/Badges';
import { LevelCard } from '../../ui/learning/LessonMap';

export default function ProfileTab() {
  const { t } = useTranslation();
  const { active } = useProfiles();
  const db = useSQLiteContext();
  const [saved, setSaved] = useState(0);
  const { stats } = useLearning(active);
  const account = useAccount();
  const showAccount = account.available && active?.ageBand === 'adult';
  const accountOn = account.userId !== null && account.linkedProfileId === active?.id;

  useFocusEffect(
    useCallback(() => {
      if (active) void savedCount(db, active.id).then(setSaved);
    }, [db, active]),
  );

  const open = (dest: '/profiles' | '/settings') => {
    if (needsParentGate(active, dest === '/profiles' ? 'switch_profile' : 'open_settings')) {
      router.push({ pathname: '/parent-gate', params: { next: dest } });
    } else {
      router.push(dest);
    }
  };

  const hero = (
    <Hero>
      <View className="items-center gap-2">
        <View className="h-24 w-24 items-center justify-center rounded-full border-4 border-gold-500 bg-sand-50/15">
          <Text className="text-5xl" accessibilityElementsHidden importantForAccessibility="no">
            {avatarGlyph(active?.avatar ?? '')}
          </Text>
        </View>
        <AppText variant="heroTitle">{active?.nickname}</AppText>
        <View className="rounded-full bg-gold-500 px-3 py-1">
          <Text maxFontSizeMultiplier={1.5} className="font-semibold text-sm text-indigo-950">
            {active ? t(`groups.${active.mode}`) : ''}
          </Text>
        </View>
      </View>
    </Hero>
  );

  return (
    <Screen hero={hero}>
      {stats && active?.mode !== 'kids' ? <LevelCard stats={stats} /> : null}
      <SectionTitle>{t('profile.badges')}</SectionTitle>
      <Badges earned={stats?.badges ?? []} />

      <SectionTitle>{t('profile.learning')}</SectionTitle>
      <ListGroup>
        <ListRow
          testID="open-saved"
          icon={Star}
          tone="gold"
          title={t('profile.saved')}
          subtitle={t('profile.savedCount', { count: saved })}
          onPress={() => router.navigate({ pathname: '/dictionary', params: { saved: '1' } })}
        />
      </ListGroup>

      {showAccount ? (
        <>
          <SectionTitle>{t('account.title')}</SectionTitle>
          <ListGroup>
            <ListRow
              testID="open-account"
              icon={Cloud}
              tone={accountOn ? 'green' : 'indigo'}
              title={t('account.title')}
              subtitle={accountOn ? t('account.rowSubOn') : t('account.rowSubOff')}
              onPress={() => router.push('/account')}
            />
          </ListGroup>
        </>
      ) : null}

      <SectionTitle>{t('profile.settingsSection')}</SectionTitle>
      <ListGroup>
        <ListRow
          testID="open-profiles"
          icon={Users}
          tone="green"
          title={t('profile.switchLearner')}
          subtitle={t('profile.switchLearnerSub')}
          onPress={() => open('/profiles')}
        />
        <View className="mx-4 h-px bg-sand-200 dark:bg-indigo-700" />
        <ListRow
          testID="open-settings"
          icon={Settings}
          title={t('profile.settings')}
          subtitle={t('profile.settingsSub')}
          onPress={() => open('/settings')}
        />
      </ListGroup>
    </Screen>
  );
}
