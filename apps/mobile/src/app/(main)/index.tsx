import { router } from 'expo-router';
import { BookA, Flame, Library, MessageCircle, RotateCcw, ScrollText, Sparkles, Star } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { audioSourceFor } from '../../audio/useListen';
import { useLearning } from '../../learning/useLearning';
import { kanuriOf } from '../../content/display';
import { useWordOfDay } from '../../content/wordOfDay';
import { useProfiles } from '../../profiles/ProfileContext';
import { avatarGlyph } from '../../ui/avatar';
import { AppText, Button, Card, Hero, Screen, SectionTitle, StatChip, Tile } from '../../ui/components';
import { ListenButton } from '../../ui/ListenButton';
import { usePalette } from '../../ui/theme';
import { useExitOnBack } from '../../navigation/useExitOnBack';

export default function Home() {
  useExitOnBack();
  const { t } = useTranslation();
  const { active } = useProfiles();
  const { entry } = useWordOfDay();
  const p = usePalette();
  const learning = useLearning(active);
  const stats = learning.stats;
  const next = learning.next;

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
      <View className="mt-2 flex-row gap-2">
        <StatChip icon={Flame} value={String(stats?.streak ?? 0)} label={t('home.streak')} />
        <StatChip icon={Star} value={String(stats?.xp ?? 0)} label={t('home.xp')} />
        <StatChip icon={BookA} value={String(stats?.wordsLearned ?? 0)} label={t('home.words')} />
      </View>
    </Hero>
  );

  return (
    <Screen hero={hero}>
      <Card
        label={entry ? `${t('home.wordOfDay')}: ${kanuriOf(entry) ?? t('entry.kanuriPending')}, ${entry.english}` : undefined}
        onPress={entry ? () => router.push({ pathname: '/entry/[id]', params: { id: entry.id } }) : undefined}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Sparkles size={18} color={p.accent} />
            <AppText variant="small">{t('home.wordOfDay')}</AppText>
          </View>
          {entry ? <ListenButton size="small" source={audioSourceFor(entry.audio)} word={kanuriOf(entry) ?? entry.english} /> : null}
        </View>
        {entry ? (
          <>
            {kanuriOf(entry) ? (
              <AppText variant="kanuri">{kanuriOf(entry)}</AppText>
            ) : (
              <AppText variant="muted" className="italic">
                {t('entry.kanuriPending')}
              </AppText>
            )}
            <AppText variant="heading">{entry.english}</AppText>
            {entry.hausa ? <AppText variant="muted">{entry.hausa}</AppText> : null}
          </>
        ) : (
          <AppText variant="muted">{t('home.contentMissing')}</AppText>
        )}
      </Card>

      {stats && stats.due > 0 ? (
        <Card testID="home-review" label={t('review.cardLabel', { count: stats.due })} onPress={() => router.push('/review')}>
          <View className="flex-row items-center gap-3">
            <RotateCcw size={22} color={p.accent} />
            <View className="flex-1">
              <AppText variant="heading">{t('review.title')}</AppText>
              <AppText variant="muted">{t('review.dueCount', { count: stats.due })}</AppText>
            </View>
          </View>
        </Card>
      ) : null}

      <Card tinted>
        <AppText variant="heading">
          {next ? (stats && stats.lessonsDone > 0 ? t('home.continueTitle') : t('home.startTitle')) : t('home.allDoneTitle')}
        </AppText>
        <AppText variant="muted">
          {next
            ? t('learn.lessonTitle', { unit: t(`categories.${next.category}`, { defaultValue: next.category }), n: next.number })
            : t('home.allDoneBody')}
        </AppText>
        <View className="mt-2">
          <Button
            testID="home-continue"
            label={next ? t('home.startLesson') : t('tabs.learn')}
            icon={Library}
            onPress={() => (next ? router.push({ pathname: '/lesson/[id]', params: { id: next.id } }) : router.navigate('/learn'))}
          />
        </View>
      </Card>

      <SectionTitle>{t('home.explore')}</SectionTitle>
      <View className="flex-row gap-3">
        <Tile testID="tile-dictionary" icon={BookA} title={t('tabs.dictionary')} subtitle={t('home.dictionarySub')} onPress={() => router.navigate('/dictionary')} />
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
