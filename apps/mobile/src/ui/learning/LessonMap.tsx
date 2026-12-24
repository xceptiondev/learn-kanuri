import { router } from 'expo-router';
import { BookOpen, Check, ChevronRight, Flame, Lock, RotateCcw, Star } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import type { LearningState } from '../../learning/useLearning';
import { AppText, Card, EmptyState, ListGroup, SectionTitle } from '../components';
import { colors, usePalette } from '../theme';

/** Level and XP towards the next level, streak and today's XP. */
export function LevelCard({ stats }: { stats: NonNullable<LearningState['stats']> }) {
  const { t } = useTranslation();
  const span = stats.nextLevel === null ? 1 : stats.nextLevel - stats.levelStart;
  const into = stats.nextLevel === null ? 1 : (stats.xp - stats.levelStart) / span;
  return (
    <Card>
      <View className="flex-row items-center justify-between">
        <AppText variant="heading" testID="level">
          {t('learn.level', { level: stats.level })}
        </AppText>
        <View className="flex-row items-center gap-1">
          <Flame size={18} color={colors.clay600} />
          <AppText variant="body" className="font-bold">
            {t('learn.streakDays', { count: stats.streak })}
          </AppText>
        </View>
      </View>
      <View
        className="h-3 overflow-hidden rounded-full bg-sand-200 dark:bg-indigo-700"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={stats.nextLevel === null ? t('learn.xpTotal', { xp: stats.xp }) : t('learn.xpToNext', { xp: stats.xp, next: stats.nextLevel })}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(into * 100) }}
      >
        <View className="h-3 rounded-full bg-gold-500" style={{ width: `${Math.max(2, Math.round(into * 100))}%` }} />
      </View>
      <AppText variant="small">
        {stats.nextLevel === null ? t('learn.xpTotal', { xp: stats.xp }) : t('learn.xpToNext', { xp: stats.xp, next: stats.nextLevel })}
      </AppText>
    </Card>
  );
}

/** The course as a path: units, lessons with stars, locks, and today's review. */
export function LessonMap({ learning, kids = false }: { learning: LearningState; kids?: boolean }) {
  const { t } = useTranslation();
  const p = usePalette();
  const { units, stars, open, stats } = learning;

  if (units.length === 0) {
    return <EmptyState icon={BookOpen} tone="indigo" title={t('learn.emptyTitle')} body={t('learn.emptyBody')} />;
  }

  return (
    <View className="gap-4">
      {stats && !kids ? <LevelCard stats={stats} /> : null}
      {stats && stats.due > 0 ? (
        <Card testID="review-card" label={t('review.cardLabel', { count: stats.due })} onPress={() => router.push('/review')}>
          <View className="flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-green-600">
              <RotateCcw size={24} color={colors.white} />
            </View>
            <View className="flex-1">
              <AppText variant="heading">{t('review.title')}</AppText>
              <AppText variant="muted">{t('review.dueCount', { count: stats.due })}</AppText>
            </View>
            <ChevronRight size={22} color={p.textMuted} />
          </View>
        </Card>
      ) : null}

      {units.map((u) => (
        <View key={u.category} className="gap-2">
          <SectionTitle>{t(`categories.${u.category}`, { defaultValue: u.category })}</SectionTitle>
          <ListGroup>
            {u.lessons.map((l, i) => {
              const isOpen = open.has(l.id);
              const s = stars.get(l.id) ?? 0;
              const passed = s >= 1;
              const name = t('learn.lessonN', { n: l.number });
              const label = [name, t('learn.lessonSub', { count: l.entryIds.length }), isOpen ? (passed ? t('learn.starsLabel', { count: s }) : t('learn.notStarted')) : t('learn.locked')].join(', ');
              return (
                <View key={l.id}>
                  {i > 0 ? <View className="mx-4 h-px bg-sand-200 dark:bg-indigo-700" /> : null}
                  <Pressable
                    testID={`lesson-${l.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ disabled: !isOpen }}
                    disabled={!isOpen}
                    onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: l.id } })}
                    className={`min-h-[64px] flex-row items-center gap-3 px-4 py-3 active:bg-sand-100 dark:active:bg-indigo-700 ${isOpen ? '' : 'opacity-60'}`}
                  >
                    <View
                      className={`h-11 w-11 items-center justify-center rounded-full ${passed ? 'bg-green-600' : isOpen ? 'bg-gold-500' : 'bg-sand-200 dark:bg-indigo-700'}`}
                    >
                      {passed ? (
                        <Check size={22} color={colors.white} />
                      ) : isOpen ? (
                        <Text className="font-bold text-lg text-indigo-950">{l.number}</Text>
                      ) : (
                        <Lock size={18} color={p.textMuted} />
                      )}
                    </View>
                    <View className="flex-1">
                      <AppText variant="heading" className="text-lg">
                        {name}
                      </AppText>
                      <AppText variant="small">{t('learn.lessonSub', { count: l.entryIds.length })}</AppText>
                    </View>
                    {passed ? (
                      <View className="flex-row">
                        {[1, 2, 3].map((n) => (
                          <Star key={n} size={16} color={colors.gold500} fill={n <= s ? colors.gold500 : 'transparent'} />
                        ))}
                      </View>
                    ) : null}
                    {isOpen ? <ChevronRight size={20} color={p.textMuted} /> : null}
                  </Pressable>
                </View>
              );
            })}
          </ListGroup>
        </View>
      ))}
    </View>
  );
}
