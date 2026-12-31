import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { BookOpen, Eye, EyeOff, Play, RotateCcw, Square, Volume2 } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';

import { audioSourceFor } from '../../audio/useListen';
import { useReadAlong } from '../../audio/useReadAlong';
import { isPlaceholder } from '../../content/pack';
import { getStory, saveReading, type Story, type StoryLine } from '../../content/stories';
import { dayKey } from '../../learning/days';
import { addXp } from '../../learning/progress';
import { useProfiles } from '../../profiles/ProfileContext';
import { AppText, Button, Card, EmptyState, PageHero, Screen } from '../../ui/components';
import { colors, usePalette } from '../../ui/theme';

/** XP for reading a story to the end, once per story. */
const XP_STORY = 30;

/** A story with read-along: each line lights up while it is heard or read. */
export default function StoryReader() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const p = usePalette();
  const { active } = useProfiles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<{ story: Story; lines: StoryLine[] } | null | undefined>(undefined);
  const [showTranslation, setShowTranslation] = useState(true);
  const [reachedEnd, setReachedEnd] = useState(false);
  const [earnedXp, setEarnedXp] = useState(0);
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const lineY = useRef(new Map<number, number>());
  const finishedOnce = useRef(false);

  useEffect(() => {
    let alive = true;
    const safeId = typeof id === 'string' && id.length <= 64 ? id : '';
    void (safeId ? getStory(db, safeId) : Promise.resolve(null)).then((d) => {
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
  }, [db, id]);

  const lines = useMemo(
    () => (data?.lines ?? []).map((l) => ({ text: isPlaceholder(l.kanuri) ? l.english : l.kanuri, audio: l.audio })),
    [data],
  );

  const onReachLine = useCallback(
    (index: number) => {
      const y = lineY.current.get(index);
      if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - 140), animated: true });
      if (!active || !data) return;
      const n = index + 1;
      const total = data.lines.length;
      void (async () => {
        const before = await db.getFirstAsync<{ finished_at: number | null }>(
          'SELECT finished_at FROM story_reads WHERE profile_id = ? AND story_id = ?',
          active.id,
          data.story.id,
        );
        await saveReading(db, active.id, data.story.id, n, total);
        if (n >= total && !finishedOnce.current) {
          finishedOnce.current = true;
          setReachedEnd(true);
          // A small reward for reading to the end, the first time only; counts towards the streak.
          if (!before?.finished_at) {
            setEarnedXp(XP_STORY);
            await addXp(db, active.id, dayKey(), XP_STORY);
          }
        }
      })();
    },
    [active, data, db],
  );

  const { current, playingAll, playAll, stop, playLine } = useReadAlong(lines, onReachLine);

  const back = () => {
    stop();
    router.back();
  };
  const titleKanuri = data && !isPlaceholder(data.story.title_kanuri) ? data.story.title_kanuri : null;
  const hero = (
    <PageHero
      title={data?.story.title_english ?? ''}
      subtitle={titleKanuri ?? (data ? t('stories.lines', { count: data.lines.length }) : undefined)}
      onBack={back}
      backLabel={t('common.back')}
    />
  );

  if (data === undefined) return <Screen hero={hero} scrollRef={scrollRef}>{null}</Screen>;
  if (data === null) {
    return (
      <Screen hero={hero}>
        <EmptyState icon={BookOpen} tone="gold" title={t('stories.notFoundTitle')} body={t('stories.notFoundBody')} />
      </Screen>
    );
  }

  const anyPlaceholder = data.lines.some((l) => isPlaceholder(l.kanuri));

  return (
    <Screen hero={hero} scrollRef={scrollRef}>
      <View className="flex-row gap-3">
        <View className="flex-1">
          {playingAll ? (
            <Button testID="read-stop" icon={Square} label={t('stories.stop')} tone="secondary" onPress={stop} />
          ) : (
            <Button testID="read-all" icon={Play} label={current === null ? t('stories.readAlong') : t('stories.readFromHere')} onPress={() => playAll(current ?? 0)} />
          )}
        </View>
        <Pressable
          testID="toggle-translation"
          accessibilityRole="switch"
          accessibilityState={{ checked: showTranslation }}
          accessibilityLabel={t('stories.translation')}
          onPress={() => setShowTranslation(!showTranslation)}
          className="min-h-[52px] flex-row items-center gap-2 rounded-full border-2 border-sand-200 px-4 dark:border-indigo-700"
        >
          {showTranslation ? <Eye size={20} color={p.text} /> : <EyeOff size={20} color={p.textMuted} />}
          <Text maxFontSizeMultiplier={1.4} className="font-semibold text-sm text-ink dark:text-sand-50">
            {t('stories.translationShort')}
          </Text>
        </Pressable>
      </View>
      {anyPlaceholder ? <AppText variant="small">{t('stories.sampleNotice')}</AppText> : null}

      {data.lines.map((line, i) => {
        const isCurrent = current === i;
        const sample = isPlaceholder(line.kanuri);
        const hasAudio = audioSourceFor(line.audio) !== null;
        return (
          <Pressable
            key={line.n}
            testID={`line-${line.n}`}
            onLayout={(e) => lineY.current.set(i, e.nativeEvent.layout.y)}
            accessibilityRole="button"
            accessibilityState={{ selected: isCurrent }}
            accessibilityLabel={[sample ? t('stories.lineSample', { n: line.n }) : line.kanuri, showTranslation ? line.english : null].filter(Boolean).join('. ')}
            accessibilityHint={hasAudio ? t('stories.tapToHear') : t('stories.tapToFollow')}
            onPress={() => playLine(i)}
            className={`flex-row gap-3 rounded-3xl border-2 p-4 ${
              isCurrent ? 'border-gold-500 bg-sand-100 dark:bg-indigo-700' : 'border-transparent bg-white dark:bg-indigo-800'
            }`}
          >
            <Text maxFontSizeMultiplier={1.3} className="w-6 pt-1 font-bold text-sm text-ink-muted dark:text-sand-200">
              {line.n}
            </Text>
            <View className="flex-1 gap-1">
              {sample ? (
                <Text maxFontSizeMultiplier={1.6} className="font-semibold text-lg italic text-ink-muted dark:text-sand-200">
                  {t('stories.lineSample', { n: line.n })}
                </Text>
              ) : (
                <Text maxFontSizeMultiplier={1.6} className="font-bold text-xl leading-8 text-indigo-700 dark:text-gold-400">
                  {line.kanuri}
                </Text>
              )}
              {showTranslation ? (
                <>
                  <AppText variant="body">{line.english}</AppText>
                  {line.hausa ? <AppText variant="muted">{line.hausa}</AppText> : null}
                </>
              ) : null}
            </View>
            {hasAudio ? <Volume2 size={18} color={isCurrent ? colors.gold500 : p.textMuted} /> : null}
          </Pressable>
        );
      })}

      {reachedEnd ? (
        <Card>
          <View className="items-center gap-2 py-2">
            <AppText variant="title" testID="story-end">
              {t('stories.theEnd')}
            </AppText>
            {earnedXp > 0 ? (
              <View className="rounded-full bg-gold-500 px-4 py-1">
                <Text maxFontSizeMultiplier={1.5} className="font-bold text-lg text-indigo-950">
                  {t('learn.xpEarned', { xp: earnedXp })}
                </Text>
              </View>
            ) : null}
          </View>
          <Button testID="read-again" tone="secondary" icon={RotateCcw} label={t('stories.readAgain')} onPress={() => playAll(0)} />
        </Card>
      ) : null}
    </Screen>
  );
}
