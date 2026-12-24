import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { BookOpen, Check, ChevronRight } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { isPlaceholder } from '../../content/pack';
import { listStories, type StoryWithProgress } from '../../content/stories';
import { AppText, EmptyState } from '../components';
import { colors, usePalette } from '../theme';

/** Story cards with where the learner stopped. Children see kids stories only. */
export function StoryList({ profileId, kids }: { profileId: string | null; kids: boolean }) {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const p = usePalette();
  const [stories, setStories] = useState<StoryWithProgress[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      void listStories(db, profileId, kids).then(setStories);
    }, [db, profileId, kids]),
  );

  if (stories === null) return null;
  if (stories.length === 0) return <EmptyState icon={BookOpen} tone="gold" title={t('stories.noneTitle')} body={t('stories.noneBody')} />;

  return (
    <View className="gap-3">
      {stories.map((s) => {
        const status = s.finished ? t('stories.finished') : s.last_line ? t('stories.continueAt', { n: s.last_line, total: s.line_count }) : t('stories.lines', { count: s.line_count });
        const kanuriTitle = isPlaceholder(s.title_kanuri) ? null : s.title_kanuri;
        return (
          <Pressable
            key={s.id}
            testID={`story-${s.id}`}
            accessibilityRole="button"
            accessibilityLabel={[s.title_english, kanuriTitle, status].filter(Boolean).join(', ')}
            onPress={() => router.push({ pathname: '/story/[id]', params: { id: s.id } })}
            className="min-h-[88px] flex-row items-center gap-4 rounded-3xl border border-sand-200 bg-white p-4 active:opacity-80 dark:border-indigo-700 dark:bg-indigo-800"
          >
            <View className={`h-14 w-14 items-center justify-center rounded-2xl ${s.finished ? 'bg-green-600' : 'bg-gold-500'}`}>
              {s.finished ? <Check size={28} color={colors.white} /> : <BookOpen size={28} color={colors.indigo950} />}
            </View>
            <View className="flex-1 gap-1">
              {kanuriTitle ? (
                <Text maxFontSizeMultiplier={1.5} className="font-bold text-lg text-indigo-700 dark:text-gold-400">
                  {kanuriTitle}
                </Text>
              ) : null}
              <AppText variant="heading" className="text-lg">
                {s.title_english}
              </AppText>
              <AppText variant="small">{status}</AppText>
            </View>
            {s.level === 'kids' && !kids ? (
              <View className="rounded-full bg-sand-100 px-2 py-1 dark:bg-indigo-700">
                <Text maxFontSizeMultiplier={1.4} className="font-semibold text-xs text-ink dark:text-sand-50">
                  {t('stories.forKids')}
                </Text>
              </View>
            ) : null}
            <ChevronRight size={20} color={p.textMuted} />
          </Pressable>
        );
      })}
    </View>
  );
}
