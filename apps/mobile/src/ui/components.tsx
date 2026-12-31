import type { LucideIcon } from 'lucide-react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { type ReactNode, type RefObject, useState } from 'react';
import { type LayoutChangeEvent, Pressable, Text, type TextProps, View } from 'react-native';
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { DiamondLattice, WovenBand } from './Pattern';
import { colors, usePalette } from './theme';

/**
 * Core building blocks. All of them:
 * - respect system font size (allowFontScaling stays on; capped at 2x so layouts survive),
 * - expose accessibility roles and labels for TalkBack,
 * - keep touch targets at least 48dp,
 * - follow the phone's light/dark setting.
 */

export function Screen({
  children,
  scroll = true,
  hero,
  padded = true,
  scrollRef,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** Lets a screen scroll itself, e.g. to follow a read-along. Pass it on the first render too: a ref added later is not attached. */
  scrollRef?: RefObject<KeyboardAwareScrollViewRef | null>;
  /** Rendered edge to edge at the top, behind the status bar. */
  hero?: ReactNode;
  padded?: boolean;
}) {
  // Edge-to-edge is always on (Android 16): the hero draws under the status bar,
  // otherwise SafeAreaView applies the system-bar insets.
  const body = <View className={`${padded ? 'px-5' : ''} pb-8 pt-5 gap-4`}>{children}</View>;
  return (
    <SafeAreaView className="flex-1 bg-sand-50 dark:bg-indigo-950" edges={hero ? ['left', 'right'] : ['top', 'left', 'right']}>
      {scroll ? (
        // Edge-to-edge Android no longer resizes the window for the keyboard,
        // so this scroll view moves the focused text field above it itself.
        <KeyboardAwareScrollView
          ref={scrollRef}
          bottomOffset={24}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1 }}
        >
          {hero}
          {body}
        </KeyboardAwareScrollView>
      ) : (
        <View className="flex-1">
          {hero}
          {body}
        </View>
      )}
    </SafeAreaView>
  );
}

/** Gradient header with a faint diamond lattice and a woven band at the bottom. */
export function Hero({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  return (
    <View onLayout={onLayout} className="overflow-hidden rounded-b-[32px]" style={{ paddingTop: insets.top + (compact ? 12 : 20) }}>
      {size.w > 0 ? (
        <>
          <Svg width={size.w} height={size.h} style={{ position: 'absolute', top: 0, left: 0 }} importantForAccessibility="no-hide-descendants">
            <Defs>
              <LinearGradient id="hero" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={colors.indigo600} />
                <Stop offset="1" stopColor={colors.indigo900} />
              </LinearGradient>
            </Defs>
            <Rect width={size.w} height={size.h} fill="url(#hero)" />
          </Svg>
          <DiamondLattice width={size.w} height={size.h} />
        </>
      ) : (
        <View className="absolute inset-0 bg-indigo-700" />
      )}
      <View className={`px-5 ${compact ? 'pb-6' : 'pb-8'} gap-3`}>{children}</View>
      {size.w > 0 ? (
        <View className="items-center pb-4">
          <WovenBand width={Math.min(size.w - 40, 260)} height={12} />
        </View>
      ) : null}
    </View>
  );
}

type Variant = 'display' | 'title' | 'heading' | 'body' | 'muted' | 'small' | 'kanuri' | 'ajami' | 'heroTitle' | 'heroBody';

const variantClass: Record<Variant, string> = {
  display: 'font-bold text-4xl text-ink dark:text-sand-50',
  title: 'font-bold text-3xl text-ink dark:text-sand-50',
  heading: 'font-semibold text-xl text-ink dark:text-sand-50',
  body: 'font-sans text-base text-ink dark:text-sand-50',
  muted: 'font-sans text-base text-ink-muted dark:text-sand-200',
  small: 'font-semibold text-sm text-ink-muted dark:text-sand-200',
  kanuri: 'font-bold text-3xl text-indigo-700 dark:text-gold-400',
  ajami: 'font-ajami text-2xl text-ink dark:text-sand-50 text-right',
  heroTitle: 'font-bold text-3xl text-sand-50',
  heroBody: 'font-sans text-base text-sand-200',
};

export function AppText({ variant = 'body', className = '', ...props }: TextProps & { variant?: Variant; className?: string }) {
  const isAjami = variant === 'ajami';
  const isHeader = variant === 'display' || variant === 'title' || variant === 'heading' || variant === 'heroTitle';
  return (
    <Text
      maxFontSizeMultiplier={2}
      accessibilityRole={isHeader ? 'header' : undefined}
      // Ajami is right-to-left; writingDirection keeps mixed text in the right order.
      style={isAjami ? { writingDirection: 'rtl' } : undefined}
      // eslint-disable-next-line security/detect-object-injection -- `variant` is a closed TypeScript union
      className={`${variantClass[variant]} ${className}`}
      {...props}
    />
  );
}

type ButtonTone = 'primary' | 'kids' | 'secondary' | 'danger' | 'onHero';

const toneClass: Record<ButtonTone, string> = {
  primary: 'bg-indigo-600 active:bg-indigo-700 dark:bg-gold-500 dark:active:bg-gold-400',
  kids: 'bg-green-600 active:bg-green-700',
  secondary: 'bg-white border border-sand-200 active:bg-sand-100 dark:bg-indigo-800 dark:border-indigo-700',
  danger: 'bg-clay-600',
  onHero: 'bg-gold-500 active:bg-gold-400',
};

const toneText: Record<ButtonTone, string> = {
  primary: 'text-white dark:text-indigo-950',
  kids: 'text-white',
  secondary: 'text-ink dark:text-sand-50',
  danger: 'text-white',
  onHero: 'text-indigo-950',
};

export function Button({
  label,
  onPress,
  tone = 'primary',
  disabled = false,
  hint,
  large = false,
  icon: Icon,
  testID,
}: {
  label: string;
  onPress: () => void;
  tone?: ButtonTone;
  disabled?: boolean;
  hint?: string;
  large?: boolean;
  icon?: LucideIcon;
  testID?: string;
}) {
  const palette = usePalette();
  // eslint-disable-next-line security/detect-object-injection -- `tone` is a closed TypeScript union
  const textClass = toneText[tone];
  const iconColor =
    tone === 'secondary' ? palette.text : tone === 'onHero' || (tone === 'primary' && palette.scheme === 'dark') ? colors.indigo950 : colors.white;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      // eslint-disable-next-line security/detect-object-injection -- `tone` is a closed TypeScript union
      className={`${toneClass[tone]} ${large ? 'min-h-[72px] rounded-3xl' : 'min-h-[52px] rounded-2xl'} flex-row items-center justify-center gap-2 px-5 ${disabled ? 'opacity-50' : ''}`}
    >
      {Icon ? <Icon size={large ? 26 : 20} color={iconColor} strokeWidth={2.2} /> : null}
      <Text maxFontSizeMultiplier={2} className={`${textClass} font-semibold ${large ? 'text-2xl' : 'text-lg'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({
  children,
  onPress,
  label,
  tinted = false,
  testID,
}: {
  children: ReactNode;
  onPress?: () => void;
  label?: string;
  tinted?: boolean;
  testID?: string;
}) {
  const body = (
    <View
      testID={onPress ? undefined : testID}
      className={`rounded-3xl p-5 gap-2 ${tinted ? 'bg-sand-100 dark:bg-indigo-700' : 'bg-white dark:bg-indigo-800'} border border-sand-200 dark:border-indigo-700`}
      style={{ elevation: 1 }}
    >
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="min-h-[48px] active:opacity-80">
      {body}
    </Pressable>
  );
}

/** Round icon badge used in tiles, rows and empty states. */
export function IconCircle({ icon: Icon, size = 44, tone = 'indigo' }: { icon: LucideIcon; size?: number; tone?: 'indigo' | 'gold' | 'green' | 'clay' }) {
  // eslint-disable-next-line security/detect-object-injection -- `tone` is a typed union, not user input
  const bg = { indigo: colors.indigo600, gold: colors.gold500, green: colors.green600, clay: colors.clay600 }[tone];
  const fg = tone === 'gold' ? colors.indigo950 : colors.white;
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg }}
      className="items-center justify-center"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Icon size={size * 0.5} color={fg} strokeWidth={2.2} />
    </View>
  );
}

export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <View className="mt-2 flex-row items-center justify-between">
      <AppText variant="heading">{children}</AppText>
      {action}
    </View>
  );
}

/** Quick-action tile for a 2-column grid. */
export function Tile({
  icon,
  title,
  subtitle,
  tone = 'indigo',
  onPress,
  badge,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  tone?: 'indigo' | 'gold' | 'green' | 'clay';
  onPress: () => void;
  badge?: string;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${title}, ${badge}` : title}
      onPress={onPress}
      className="min-h-[120px] flex-1 justify-between rounded-3xl border border-sand-200 bg-white p-4 active:opacity-80 dark:border-indigo-700 dark:bg-indigo-800"
      style={{ elevation: 1 }}
    >
      <View className="flex-row items-start justify-between">
        <IconCircle icon={icon} tone={tone} />
        {badge ? (
          <View className="rounded-full bg-sand-100 px-2 py-1 dark:bg-indigo-700">
            <Text maxFontSizeMultiplier={1.5} className="font-semibold text-xs text-ink-muted dark:text-sand-200">
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
      <View className="gap-1">
        <AppText variant="heading" className="text-lg">
          {title}
        </AppText>
        {subtitle ? <AppText variant="small">{subtitle}</AppText> : null}
      </View>
    </Pressable>
  );
}

/** Small stat pill for the hero (streak, XP, words). */
export function StatChip({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <View
      className="flex-1 flex-row items-center gap-2 rounded-2xl px-3 py-2"
      style={{ backgroundColor: 'rgba(251,247,240,0.12)' }}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Icon size={18} color={colors.gold400} strokeWidth={2.4} />
      <View>
        <Text maxFontSizeMultiplier={1.6} className="font-bold text-base text-sand-50">
          {value}
        </Text>
        <Text maxFontSizeMultiplier={1.6} className="font-sans text-xs text-sand-200">
          {label}
        </Text>
      </View>
    </View>
  );
}

/** Settings-style row with icon, title, optional subtitle and chevron. */
export function ListRow({
  icon,
  title,
  subtitle,
  onPress,
  tone = 'indigo',
  trailing,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  tone?: 'indigo' | 'gold' | 'green' | 'clay';
  trailing?: ReactNode;
  testID?: string;
}) {
  const palette = usePalette();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      disabled={!onPress}
      onPress={onPress}
      className="min-h-[64px] flex-row items-center gap-4 px-4 py-3 active:bg-sand-100 dark:active:bg-indigo-700"
    >
      <IconCircle icon={icon} size={40} tone={tone} />
      <View className="flex-1">
        <AppText variant="body" className="font-semibold">
          {title}
        </AppText>
        {subtitle ? <AppText variant="small">{subtitle}</AppText> : null}
      </View>
      {trailing ?? (onPress ? <ChevronRight size={20} color={palette.textMuted} /> : null)}
    </Pressable>
  );
}

/** Groups ListRows in one rounded card with dividers. */
export function ListGroup({ children }: { children: ReactNode }) {
  return (
    <View className="overflow-hidden rounded-3xl border border-sand-200 bg-white dark:border-indigo-700 dark:bg-indigo-800">
      {children}
    </View>
  );
}

/** Friendly "what's coming" screen instead of a bare "Coming soon". */
export function EmptyState({
  icon,
  title,
  body,
  points,
  tone = 'indigo',
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  points?: string[];
  tone?: 'indigo' | 'gold' | 'green' | 'clay';
}) {
  return (
    <Card>
      <View className="items-center gap-3 py-4">
        <IconCircle icon={icon} size={72} tone={tone} />
        <AppText variant="heading" className="text-center">
          {title}
        </AppText>
        <AppText variant="muted" className="text-center">
          {body}
        </AppText>
      </View>
      {points?.map((p) => (
        <View key={p} className="flex-row items-start gap-3 py-1">
          <View className="mt-2 h-2 w-2 rotate-45 bg-gold-500" />
          <AppText variant="body" className="flex-1">
            {p}
          </AppText>
        </View>
      ))}
    </Card>
  );
}

/** Standard page header: hero with title, subtitle and an optional back button. */
export function PageHero({
  title,
  subtitle,
  onBack,
  backLabel = 'Back',
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
}) {
  return (
    <Hero compact>
      <View className="flex-row items-center gap-2">
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            onPress={onBack}
            hitSlop={8}
            className="-ml-2 h-12 w-12 items-center justify-center rounded-full active:bg-sand-50/15"
          >
            <ChevronLeft size={28} color={colors.sand50} />
          </Pressable>
        ) : null}
        <View className="flex-1">
          <AppText variant="heroTitle">{title}</AppText>
          {subtitle ? <AppText variant="heroBody">{subtitle}</AppText> : null}
        </View>
        {right}
      </View>
    </Hero>
  );
}
