import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowRight, CalendarCheck } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { audioSourceFor } from '../audio/useListen';
import { allEntries, type Entry } from '../content/entries';
import { dayKey } from '../learning/days';
import { makeExercises, seededRng } from '../learning/exercises';
import { dueEntries, recordAnswer } from '../learning/progress';
import { XP_PER_CORRECT } from '../learning/rewards';
import { useProfiles } from '../profiles/ProfileContext';
import { AppText, Button, Card, EmptyState, PageHero, Screen } from '../ui/components';
import { QuizRunner } from '../ui/learning/QuizRunner';

/** Spaced review: the words due today, as a short quiz. */
export default function Review() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const { active } = useProfiles();
  // A fresh shuffle each time the screen opens (not security-sensitive).
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 32));
  const [due, setDue] = useState<Entry[] | null>(null);
  const [pool, setPool] = useState<Entry[]>([]);
  const [done, setDone] = useState<{ score: number; total: number } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!active || done) return;
      void Promise.all([dueEntries(db, active.id, dayKey()), allEntries(db)]).then(([d, all]) => {
        setDue(d);
        setPool(all);
      });
    }, [db, active, done]),
  );

  const exercises = useMemo(
    () =>
      due
        ? makeExercises(due, pool, {
            kids: active?.mode === 'kids',
            hasAudio: (e) => audioSourceFor(e.audio) !== null,
            rng: seededRng(seed),
          })
        : [],
    [due, pool, active, seed],
  );

  const hero = <PageHero title={t('review.title')} subtitle={t('review.subtitle')} onBack={() => router.back()} backLabel={t('common.back')} />;
  if (!active || due === null) return <Screen hero={hero}>{null}</Screen>;

  if (done) {
    return (
      <Screen hero={hero}>
        <Card>
          <View className="items-center gap-3 py-2">
            <AppText variant="title" testID="review-result">
              {t('review.doneTitle')}
            </AppText>
            <AppText variant="body">{t('learn.score', { score: done.score, total: done.total })}</AppText>
            <View className="rounded-full bg-gold-500 px-4 py-1">
              <Text maxFontSizeMultiplier={1.5} className="font-bold text-lg text-indigo-950">
                {t('learn.xpEarned', { xp: done.score * XP_PER_CORRECT })}
              </Text>
            </View>
          </View>
        </Card>
        <Button testID="review-done" large icon={ArrowRight} label={t('common.continue')} onPress={() => router.back()} />
      </Screen>
    );
  }

  if (due.length === 0) {
    return (
      <Screen hero={hero}>
        <EmptyState icon={CalendarCheck} tone="green" title={t('review.noneTitle')} body={t('review.noneBody')} />
      </Screen>
    );
  }

  return (
    <Screen hero={hero}>
      <QuizRunner
        exercises={exercises}
        kids={active.mode === 'kids'}
        onAnswer={async (entry, correct) => {
          await recordAnswer(db, active.id, entry.id, correct, dayKey());
        }}
        onFinish={(score, total) => setDone({ score, total })}
      />
    </Screen>
  );
}
