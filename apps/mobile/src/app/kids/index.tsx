import { router } from 'expo-router';
import { Library, Lock, Shapes, Sparkles } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { useWordOfDay } from '../../content/wordOfDay';
import { useProfiles } from '../../profiles/ProfileContext';
import { avatarGlyph } from '../../ui/avatar';
import { AppText, Card, Hero, IconCircle, Screen } from '../../ui/components';
import { colors, usePalette } from '../../ui/theme';
import { useExitOnBack } from '../../navigation/useExitOnBack';

/**
 * Kids mode (SPEC §3): big friendly buttons, no ads, no links, no sharing, no accounts.
 * The only way out is the Grown-ups button, which opens the parent gate.
 */
export default function KidsHome() {
  useExitOnBack();
  const { t } = useTranslation();
  const { active } = useProfiles();
  const { entry } = useWordOfDay();
  const p = usePalette();

  const hero = (
    <Hero>
      <View className="flex-row items-center gap-4">
        <View className="h-20 w-20 items-center justify-center rounded-full border-4 border-gold-500 bg-sand-50/15">
          <Text className="text-5xl" accessibilityElementsHidden importantForAccessibility="no">
            {avatarGlyph(active?.avatar ?? '')}
          </Text>
        </View>
        <View className="flex-1">
          <AppText variant="heroTitle">{t('kids.title', { name: active?.nickname ?? '' })}</AppText>
          <AppText variant="heroBody">{t('kids.subtitle')}</AppText>
        </View>
      </View>
    </Hero>
  );

  return (
    <Screen hero={hero}>
      <Card>
        <View className="flex-row items-center gap-2">
          <Sparkles size={20} color={p.accent} />
          <AppText variant="small">{t('home.wordOfDay')}</AppText>
        </View>
        {entry ? (
          <>
            <AppText variant="kanuri" className="text-4xl">
              {entry.kanuri}
            </AppText>
            <AppText variant="heading">{entry.english}</AppText>
          </>
        ) : (
          <AppText variant="muted">{t('home.contentMissing')}</AppText>
        )}
      </Card>

      {/* Built in Phases 2–4; shown now so children see what's coming. */}
      <View className="flex-row gap-3">
        <KidsTile icon={Shapes} color={colors.green600} label={t('kids.words')} soon={t('common.soon')} />
        <KidsTile icon={Library} color={colors.clay600} label={t('kids.stories')} soon={t('common.soon')} />
      </View>

      <AppText variant="small" className="text-center">
        {t('common.placeholderNotice')}
      </AppText>

      <Pressable
        testID="grown-ups"
        accessibilityRole="button"
        accessibilityLabel={t('kids.grownUps')}
        onPress={() => router.push({ pathname: '/parent-gate', params: { next: '/profiles' } })}
        className="mt-2 min-h-[52px] flex-row items-center justify-center gap-2 self-center rounded-full border border-sand-200 px-5 dark:border-indigo-700"
      >
        <Lock size={16} color={p.textMuted} />
        <AppText variant="small">{t('kids.grownUps')}</AppText>
      </Pressable>
    </Screen>
  );
}

function KidsTile({ icon, color, label, soon }: { icon: typeof Shapes; color: string; label: string; soon: string }) {
  return (
    <View
      className="min-h-[150px] flex-1 items-center justify-center gap-3 rounded-3xl p-4"
      style={{ backgroundColor: color, opacity: 0.92 }}
      accessible
      accessibilityLabel={`${label}, ${soon}`}
    >
      <IconCircle icon={icon} size={64} tone="gold" />
      <Text maxFontSizeMultiplier={1.6} className="font-bold text-2xl text-white">
        {label}
      </Text>
      <View className="rounded-full bg-white/20 px-3 py-1">
        <Text maxFontSizeMultiplier={1.5} className="font-semibold text-xs text-white">
          {soon}
        </Text>
      </View>
    </View>
  );
}
