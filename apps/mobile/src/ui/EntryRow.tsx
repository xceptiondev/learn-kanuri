import { memo } from 'react';
import { router } from 'expo-router';
import { ChevronRight, Star, Volume2 } from './icons';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { audioSourceFor } from '../audio/useListen';
import { kanuriOf } from '../content/display';
import type { Entry } from '../content/entries';
import { AppText } from './components';
import { usePalette } from './theme';

/** One word or phrase in a list. Opens its detail page. */
/** Memoised: long word lists re-render only the rows that change. */
export const EntryRow = memo(function EntryRow({ entry, saved = false }: { entry: Entry; saved?: boolean }) {
  const { t } = useTranslation();
  const p = usePalette();
  const kanuri = kanuriOf(entry);
  const hasAudio = audioSourceFor(entry.audio) !== null;
  const meaning = [entry.english, entry.hausa].filter(Boolean).join(' · ');
  const label = [kanuri ?? t('entry.kanuriPending'), meaning, entry.kind === 'phrase' ? t('entry.phrase') : null, saved ? t('entry.saved') : null]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      testID={`entry-${entry.id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })}
      className="min-h-[64px] flex-row items-center gap-3 px-4 py-3 active:bg-sand-100 dark:active:bg-indigo-700"
    >
      <View className="flex-1 gap-1">
        {kanuri ? (
          <Text maxFontSizeMultiplier={1.6} className="font-bold text-lg text-indigo-700 dark:text-gold-400">
            {kanuri}
          </Text>
        ) : (
          <Text maxFontSizeMultiplier={1.6} className="font-semibold text-base italic text-ink-muted dark:text-sand-200">
            {t('entry.kanuriPending')}
          </Text>
        )}
        <AppText variant="body" numberOfLines={2}>
          {meaning}
        </AppText>
      </View>
      {entry.kind === 'phrase' ? (
        <View className="rounded-full bg-green-600 px-2 py-1">
          <Text maxFontSizeMultiplier={1.4} className="font-semibold text-xs text-sand-50">
            {t('entry.phrase')}
          </Text>
        </View>
      ) : null}
      {saved ? <Star size={18} color={p.accent} fill={p.accent} /> : null}
      {hasAudio ? <Volume2 size={18} color={p.textMuted} /> : null}
      <ChevronRight size={20} color={p.textMuted} />
    </Pressable>
  );
});

export function Divider() {
  return <View className="mx-4 h-px bg-sand-200 dark:bg-indigo-700" />;
}
