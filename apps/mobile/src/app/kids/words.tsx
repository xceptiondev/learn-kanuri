import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Volume2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { audioSourceFor } from '../../audio/useListen';
import { kanuriOf } from '../../content/display';
import { type Entry, findEntries } from '../../content/entries';
import { AppText, PageHero, Screen } from '../../ui/components';
import { colors } from '../../ui/theme';

const TILE_COLORS = [colors.indigo600, colors.green600, colors.clay600, colors.indigo800];

/** Kids words: big picture-book cards, one word each. Tap a card to see and hear it. */
export default function KidsWords() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const [words, setWords] = useState<Entry[]>([]);

  useFocusEffect(
    useCallback(() => {
      void findEntries(db, { kind: 'word' }).then(setWords);
    }, [db]),
  );

  return (
    <Screen hero={<PageHero title={t('kids.wordsTitle')} subtitle={t('kids.wordsSub')} onBack={() => router.back()} backLabel={t('common.back')} />}>
      <View className="flex-row flex-wrap justify-between gap-y-3">
        {words.map((w, i) => {
          const kanuri = kanuriOf(w);
          return (
            <Pressable
              key={w.id}
              testID={`kids-word-${w.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${kanuri ?? t('entry.kanuriPending')}, ${w.english}`}
              onPress={() => router.push({ pathname: '/entry/[id]', params: { id: w.id } })}
              className="min-h-[130px] w-[48%] justify-between rounded-3xl p-4 active:opacity-80"
              style={{ backgroundColor: TILE_COLORS[i % TILE_COLORS.length] }}
            >
              <Text maxFontSizeMultiplier={1.5} className="font-bold text-2xl text-white" numberOfLines={2}>
                {kanuri ?? '…'}
              </Text>
              <View className="flex-row items-end justify-between">
                <Text maxFontSizeMultiplier={1.5} className="flex-1 font-semibold text-lg text-sand-100" numberOfLines={2}>
                  {w.english}
                </Text>
                {audioSourceFor(w.audio) !== null ? <Volume2 size={22} color={colors.gold400} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <AppText variant="small" className="text-center">
        {t('common.placeholderNotice')}
      </AppText>
    </Screen>
  );
}
