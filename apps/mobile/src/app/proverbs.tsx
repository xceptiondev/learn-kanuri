import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ScrollText } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { audioSourceFor } from '../audio/useListen';
import { kanuriOf } from '../content/display';
import { type Entry, findEntries } from '../content/entries';
import { AppText, EmptyState, PageHero, Screen } from '../ui/components';
import { ListenButton } from '../ui/ListenButton';

/** Proverbs: the Kanuri, a word-for-word English, and what it means. */
export default function Proverbs() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const [proverbs, setProverbs] = useState<Entry[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      void findEntries(db, { kind: 'proverb' }).then(setProverbs);
    }, [db]),
  );

  return (
    <Screen hero={<PageHero title={t('proverbs.title')} subtitle={t('proverbs.subtitle')} onBack={() => router.back()} backLabel={t('common.back')} />}>
      {proverbs === null ? null : proverbs.length === 0 ? (
        <EmptyState icon={ScrollText} tone="clay" title={t('proverbs.noneTitle')} body={t('proverbs.noneBody')} />
      ) : (
        proverbs.map((e) => {
          const kanuri = kanuriOf(e);
          return (
            <Pressable
              key={e.id}
              testID={`proverb-${e.id}`}
              accessibilityRole="button"
              accessibilityLabel={[kanuri ?? t('entry.kanuriPending'), e.english, e.note].filter(Boolean).join('. ')}
              onPress={() => router.push({ pathname: '/entry/[id]', params: { id: e.id } })}
              className="gap-2 rounded-3xl border-l-4 border-clay-600 bg-white p-5 active:opacity-80 dark:bg-indigo-800"
            >
              <View className="flex-row items-start gap-3">
                <View className="flex-1">
                  {kanuri ? (
                    <Text maxFontSizeMultiplier={1.5} className="font-bold text-xl text-indigo-700 dark:text-gold-400">
                      {kanuri}
                    </Text>
                  ) : (
                    <Text maxFontSizeMultiplier={1.5} className="font-semibold text-base italic text-ink-muted dark:text-sand-200">
                      {t('entry.kanuriPending')}
                    </Text>
                  )}
                </View>
                <ListenButton size="small" source={audioSourceFor(e.audio)} word={kanuri ?? e.english} />
              </View>
              <AppText variant="body" className="italic">
                {e.english}
              </AppText>
              {e.note ? (
                <View className="gap-1 rounded-2xl bg-sand-100 p-3 dark:bg-indigo-700">
                  <AppText variant="small">{t('proverbs.meaning')}</AppText>
                  <AppText variant="body">{e.note}</AppText>
                </View>
              ) : null}
            </Pressable>
          );
        })
      )}
      <AppText variant="small" className="text-center">
        {t('common.placeholderNotice')}
      </AppText>
    </Screen>
  );
}
