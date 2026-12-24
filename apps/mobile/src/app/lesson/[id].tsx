import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowRight, Lock, RotateCcw, Star } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { audioSourceFor } from '../../audio/useListen';
import { dayKey } from '../../learning/days';
import { makeExercises, seededRng } from '../../learning/exercises';
import { lessonKanuri } from '../../learning/labels';
import { completeLesson, type LessonResult, recordAnswer } from '../../learning/progress';
import { XP_PER_CORRECT } from '../../learning/rewards';
import { useLearning } from '../../learning/useLearning';
import { useProfiles } from '../../profiles/ProfileContext';
import { AppText, Button, Card, EmptyState, PageHero, Screen } from '../../ui/components';
import { QuizRunner } from '../../ui/learning/QuizRunner';
import { ListenButton } from '../../ui/ListenButton';
import { colors } from '../../ui/theme';

type Phase = { kind: 'cards'; at: number } | { kind: 'quiz'; round: number } | { kind: 'done'; score: number; total: number; result: LessonResult };

/** A lesson: meet the words (cards), practise them (quiz), see the result. */
export default function LessonScreen() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const { active } = useProfiles();
  // A fresh shuffle each time the screen opens (not security-sensitive).
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 32));
  const { id } = useLocalSearchParams<{ id: string }>();
  const learning = useLearning(active);
  const [phase, setPhase] = useState<Phase>({ kind: 'cards', at: 0 });
  const kids = active?.mode === 'kids';

  const lesson = useMemo(() => learning.units.flatMap((u) => u.lessons).find((l) => l.id === id) ?? null, [learning.units, id]);
  const items = useMemo(() => (lesson ? lesson.entryIds.map((x) => learning.entries.get(x)).filter((e) => e !== undefined) : []), [lesson, learning.entries]);
  const round = phase.kind === 'quiz' ? phase.round : 0;
  const exercises = useMemo(
    () =>
      makeExercises(items, [...learning.entries.values()], {
        kids,
        hasAudio: (e) => audioSourceFor(e.audio) !== null,
        rng: seededRng(seed + round),
      }),
    [items, learning.entries, kids, round, seed],
  );

  const title = lesson ? t('learn.lessonTitle', { unit: t(`categories.${lesson.category}`, { defaultValue: lesson.category }), n: lesson.number }) : '';
  const back = () => router.back();
  const hero = <PageHero title={title} subtitle={t('learn.lessonSub', { count: items.length })} onBack={back} backLabel={t('common.back')} />;

  if (!learning.ready || !active) return <Screen hero={hero}>{null}</Screen>;
  if (!lesson || items.length === 0) {
    return (
      <Screen hero={hero}>
        <EmptyState icon={Lock} tone="gold" title={t('learn.notFoundTitle')} body={t('learn.notFoundBody')} />
      </Screen>
    );
  }
  if (!learning.open.has(lesson.id)) {
    return (
      <Screen hero={hero}>
        <EmptyState icon={Lock} tone="gold" title={t('learn.lockedTitle')} body={t('learn.lockedBody')} />
      </Screen>
    );
  }

  if (phase.kind === 'cards') {
    const e = items[phase.at]!;
    const k = lessonKanuri(e, t);
    const last = phase.at + 1 >= items.length;
    return (
      <Screen hero={hero}>
        <AppText variant="small">{t('learn.meetWords', { n: phase.at + 1, total: items.length })}</AppText>
        <Card testID={`card-${e.id}`}>
          <Text maxFontSizeMultiplier={1.5} className={`font-bold text-4xl text-indigo-700 dark:text-gold-400 ${k.sample ? 'italic' : ''}`}>
            {k.text}
          </Text>
          <AppText variant="title">{e.english}</AppText>
          {e.hausa ? <AppText variant="muted">{e.hausa}</AppText> : null}
          <View className="mt-2">
            <ListenButton source={audioSourceFor(e.audio)} word={k.text} />
          </View>
          {e.note ? <AppText variant="muted">{e.note}</AppText> : null}
        </Card>
        {k.sample ? <AppText variant="small">{t('learn.sampleNotice')}</AppText> : null}
        <Button
          testID="next-card"
          large
          icon={ArrowRight}
          label={last ? t('learn.startPractice') : t('learn.nextWord')}
          onPress={() => setPhase(last ? { kind: 'quiz', round: 0 } : { kind: 'cards', at: phase.at + 1 })}
        />
      </Screen>
    );
  }

  if (phase.kind === 'quiz') {
    return (
      <Screen hero={hero}>
        <QuizRunner
          key={phase.round}
          exercises={exercises}
          kids={kids}
          onAnswer={async (entry, correct) => {
            await recordAnswer(db, active.id, entry.id, correct, dayKey());
          }}
          onFinish={(score, total) => {
            void completeLesson(db, active.id, lesson.id, score, total, dayKey()).then((result) =>
              setPhase({ kind: 'done', score, total, result }),
            );
          }}
        />
      </Screen>
    );
  }

  const { score, total, result } = phase;
  const xp = score * XP_PER_CORRECT + result.bonusXp;
  return (
    <Screen hero={hero}>
      <Card>
        <View className="items-center gap-3 py-2" accessible accessibilityLabel={t('learn.starsLabel', { count: result.stars })}>
          <View className="flex-row gap-2">
            {[1, 2, 3].map((n) => (
              <Star key={n} size={44} color={colors.gold500} fill={n <= result.stars ? colors.gold500 : 'transparent'} />
            ))}
          </View>
          <AppText variant="title" testID="lesson-result">
            {result.passed ? t('learn.passedTitle') : t('learn.tryAgainTitle')}
          </AppText>
          <AppText variant="body">{t('learn.score', { score, total })}</AppText>
          <View className="rounded-full bg-gold-500 px-4 py-1">
            <Text maxFontSizeMultiplier={1.5} className="font-bold text-lg text-indigo-950">
              {t('learn.xpEarned', { xp })}
            </Text>
          </View>
          {result.passed ? null : <AppText variant="muted">{t('learn.tryAgainBody')}</AppText>}
        </View>
      </Card>
      {result.passed ? (
        <Button testID="lesson-done" large icon={ArrowRight} label={t('common.continue')} onPress={back} />
      ) : null}
      <Button
        testID="lesson-again"
        tone={result.passed ? 'secondary' : 'primary'}
        icon={RotateCcw}
        label={t('learn.tryAgain')}
        onPress={() => setPhase({ kind: 'quiz', round: phase.kind === 'done' ? Date.now() : 0 })}
      />
    </Screen>
  );
}
