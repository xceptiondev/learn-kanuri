import { router } from 'expo-router';
import { BookA, Flame, Library, MessageCircle, ScrollText, Sparkles, Star, Volume2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useWordOfDay } from '../../content/wordOfDay';
import { useProfiles } from '../../profiles/ProfileContext';
import { avatarGlyph } from '../../ui/avatar';
import { AppText, Button, Card, Hero, Screen, SectionTitle, StatChip, Tile } from '../../ui/components';
import { usePalette } from '../../ui/theme';
import { useExitOnBack } from '../../navigation/useExitOnBack';

export default function Home() {
  useExitOnBack();
  const { t } = useTranslation();
  const { active } = useProfiles();
  const { entry } = useWordOfDay();
  const p = usePalette();

  const hero = (
    <Hero>
      <View className="flex-row items-center gap-3">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-sand-50/15">
          <Text className="text-3xl" accessibilityElementsHidden importantForAccessibility="no">
            {avatarGlyph(active?.avatar ?? '')}
          </Text>
        </View>
        <View className="flex-1">
          <AppText variant="heroTitle" numberOfLines={1}>
            {t('home.greeting', { name: active?.nickname ?? '' })}
          </AppText>
          <AppText variant="heroBody">{t('home.greetingSub')}</AppText>
        </View>
      </View>
      {/* Progress is tracked from Phase 3; zeros are honest until then. */}
      <View className="mt-2 flex-row gap-2">
        <StatChip icon={Flame} value="0" label={t('home.streak')} />
        <StatChip icon={Star} value="0" label={t('home.xp')} />
        <StatChip icon={BookA} value="0" label={t('home.words')} />
      </View>
    </Hero>
  );

  return (
    <Screen hero={hero}>
      <Card>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Sparkles size={18} color={p.accent} />
            <AppText variant="small">{t('home.wordOfDay')}</AppText>
          </View>
          <View
            className="flex-row items-center gap-1 rounded-full bg-sand-100 px-3 py-1 dark:bg-indigo-700"
            accessible
            accessibilityLabel={t('home.audioSoon')}
          >
            <Volume2 size={14} color={p.textMuted} />
            <Text maxFontSizeMultiplier={1.5} className="font-semibold text-xs text-ink-muted dark:text-sand-200">
              {t('common.soon')}
            </Text>
          </View>
        </View>
        {entry ? (
          <>
            <AppText variant="kanuri">{entry.kanuri}</AppText>
            <AppText variant="heading">{entry.english}</AppText>
            {entry.hausa ? <AppText variant="muted">{entry.hausa}</AppText> : null}
          </>
        ) : (
          <AppText variant="muted">{t('home.contentMissing')}</AppText>
        )}
      </Card>

      <Card tinted>
        <AppText variant="heading">{t('home.startTitle')}</AppText>
        <AppText variant="muted">{t('home.startBody')}</AppText>
        <View className="mt-2">
          <Button label={t('tabs.learn')} icon={Library} onPress={() => router.navigate('/learn')} />
        </View>
      </Card>

      <SectionTitle>{t('home.explore')}</SectionTitle>
      <View className="flex-row gap-3">
        <Tile icon={BookA} title={t('tabs.dictionary')} subtitle={t('home.dictionarySub')} onPress={() => router.navigate('/dictionary')} />
        <Tile icon={MessageCircle} tone="green" title={t('tabs.phrases')} subtitle={t('home.phrasesSub')} onPress={() => router.navigate('/phrases')} />
      </View>
      <View className="flex-row gap-3">
        <Tile icon={Library} tone="gold" title={t('home.stories')} subtitle={t('home.storiesSub')} badge={t('common.soon')} onPress={() => router.navigate('/learn')} />
        <Tile icon={ScrollText} tone="clay" title={t('home.proverbs')} subtitle={t('home.proverbsSub')} badge={t('common.soon')} onPress={() => router.navigate('/learn')} />
      </View>

      <AppText variant="small" className="text-center">
        {t('common.placeholderNotice')}
      </AppText>
    </Screen>
  );
}
