import { BookA, BookOpen, Flame, GraduationCap, Library, Star } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { BADGES, type BadgeId } from '../../learning/rewards';
import { colors, usePalette } from '../theme';

const ICONS: Record<BadgeId, typeof Star> = {
  firstLesson: GraduationCap,
  firstStory: BookOpen,
  streak3: Flame,
  streak7: Flame,
  words25: BookA,
  words100: Library,
  xp500: Star,
};

/** All badges; earned ones in colour, the rest faded with what it takes to earn them. */
export function Badges({ earned }: { earned: readonly BadgeId[] }) {
  const { t } = useTranslation();
  const p = usePalette();
  return (
    <View className="flex-row flex-wrap justify-between gap-y-3">
      {BADGES.map(({ id }) => {
        const has = earned.includes(id);
        const Icon = ICONS[id]; // eslint-disable-line security/detect-object-injection -- id is a BadgeId
        return (
          <View
            key={id}
            testID={`badge-${id}`}
            accessible
            accessibilityLabel={`${t(`badges.${id}`)}: ${has ? t('badges.earned') : t(`badges.${id}How`)}`}
            className={`w-[31%] items-center gap-1 rounded-2xl border p-3 ${has ? 'border-gold-500 bg-white dark:bg-indigo-800' : 'border-sand-200 bg-sand-50 opacity-60 dark:border-indigo-700 dark:bg-indigo-900'}`}
          >
            <View className={`h-12 w-12 items-center justify-center rounded-full ${has ? 'bg-gold-500' : 'bg-sand-200 dark:bg-indigo-700'}`}>
              <Icon size={24} color={has ? colors.indigo950 : p.textMuted} />
            </View>
            <Text maxFontSizeMultiplier={1.4} className="text-center font-semibold text-xs text-ink dark:text-sand-50" numberOfLines={2}>
              {t(`badges.${id}`)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
