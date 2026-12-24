import { Pause, Volume2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { useListen } from '../audio/useListen';
import { colors, usePalette } from './theme';

/**
 * Listen button for a word or phrase. With no recording yet it says so
 * plainly instead of showing a button that does nothing.
 */
export function ListenButton({ source, word, size = 'large' }: { source: number | null; word: string; size?: 'large' | 'small' }) {
  const { t } = useTranslation();
  const p = usePalette();
  const { available, playing, toggle } = useListen(source);
  const Icon = playing ? Pause : Volume2;

  if (!available) {
    return (
      <View
        className="flex-row items-center gap-1 self-start rounded-full bg-sand-100 px-3 py-1 dark:bg-indigo-700"
        accessible
        accessibilityLabel={t('audio.notYet')}
      >
        <Volume2 size={14} color={p.textMuted} />
        <Text maxFontSizeMultiplier={1.5} className="font-semibold text-xs text-ink-muted dark:text-sand-200">
          {t('audio.notYetShort')}
        </Text>
      </View>
    );
  }

  const label = playing ? t('audio.stop') : t('audio.listenTo', { word });
  if (size === 'small') {
    return (
      <Pressable
        testID="listen"
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => void toggle()}
        hitSlop={8}
        className="h-12 w-12 items-center justify-center rounded-full bg-gold-500 active:opacity-80"
      >
        <Icon size={22} color={colors.indigo950} />
      </Pressable>
    );
  }
  return (
    <Pressable
      testID="listen"
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => void toggle()}
      className="min-h-[56px] flex-row items-center justify-center gap-2 self-start rounded-full bg-gold-500 px-6 active:opacity-80"
    >
      <Icon size={24} color={colors.indigo950} />
      <Text maxFontSizeMultiplier={1.4} className="font-bold text-lg text-indigo-950">
        {playing ? t('audio.stopShort') : t('audio.listen')}
      </Text>
    </Pressable>
  );
}
