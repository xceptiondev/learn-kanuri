import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useWordOfDay } from '../../content/wordOfDay';
import { useProfiles } from '../../profiles/ProfileContext';
import { avatarGlyph } from '../../ui/avatar';
import { AppText, Button, Card, Screen } from '../../ui/components';

/**
 * Kids mode (SPEC §3): big buttons, no ads, no links, no sharing, no accounts.
 * The only way out is the Grown-ups button, which opens the parent gate.
 */
export default function KidsHome() {
  const { t } = useTranslation();
  const { active } = useProfiles();
  const { entry } = useWordOfDay();

  return (
    <Screen>
      <View className="flex-row items-center gap-3">
        <Text className="text-5xl" accessibilityElementsHidden importantForAccessibility="no">
          {avatarGlyph(active?.avatar ?? '')}
        </Text>
        <AppText variant="title">{t('kids.title', { name: active?.nickname ?? '' })}</AppText>
      </View>

      <Card>
        <AppText variant="muted">{t('home.wordOfDay')}</AppText>
        {entry ? (
          <>
            <AppText variant="kanuri" className="text-4xl">
              {entry.kanuri}
            </AppText>
            <AppText variant="heading">{entry.english}</AppText>
          </>
        ) : (
          <AppText variant="muted">{t('home.contentMissing')}</AppText>
        )}
      </Card>

      {/* Built in Phases 2–4; shown now so children see what's coming. */}
      <Button large tone="kids" label={`${t('kids.words')} · ${t('common.comingSoon')}`} onPress={() => {}} disabled />
      <Button large tone="kids" label={`${t('kids.stories')} · ${t('common.comingSoon')}`} onPress={() => {}} disabled />
      <AppText variant="muted">{t('common.placeholderNotice')}</AppText>

      <Button
        testID="grown-ups"
        tone="secondary"
        label={t('kids.grownUps')}
        onPress={() => router.push({ pathname: '/parent-gate', params: { next: '/profiles' } })}
      />
    </Screen>
  );
}
