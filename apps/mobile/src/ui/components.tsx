import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, type TextProps, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/**
 * Core building blocks. All of them:
 * - respect system font size (allowFontScaling stays on; capped at 2x so layouts survive),
 * - expose accessibility roles and labels for TalkBack,
 * - keep touch targets at least 48dp.
 */

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  // Edge-to-edge is always on (Android 16): SafeAreaView applies the system-bar insets.
  return (
    <SafeAreaView className="flex-1 bg-sand-50 dark:bg-indigo-900" edges={['top', 'bottom', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerClassName="px-5 py-6 gap-4" keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View className="flex-1 px-5 py-6 gap-4">{children}</View>
      )}
    </SafeAreaView>
  );
}

type Variant = 'title' | 'heading' | 'body' | 'muted' | 'kanuri' | 'ajami';

const variantClass: Record<Variant, string> = {
  title: 'font-bold text-3xl text-ink dark:text-sand-50',
  heading: 'font-semibold text-xl text-ink dark:text-sand-50',
  body: 'font-sans text-base text-ink dark:text-sand-50',
  muted: 'font-sans text-base text-ink-muted dark:text-sand-200',
  kanuri: 'font-semibold text-2xl text-indigo-700 dark:text-sand-50',
  ajami: 'font-ajami text-2xl text-ink dark:text-sand-50 text-right',
};

export function AppText({ variant = 'body', className = '', ...props }: TextProps & { variant?: Variant; className?: string }) {
  const isAjami = variant === 'ajami';
  return (
    <Text
      maxFontSizeMultiplier={2}
      accessibilityRole={variant === 'title' || variant === 'heading' ? 'header' : undefined}
      // Ajami is right-to-left; writingDirection keeps mixed text in the right order.
      style={isAjami ? { writingDirection: 'rtl' } : undefined}
      // eslint-disable-next-line security/detect-object-injection -- `variant` is a closed TypeScript union
      className={`${variantClass[variant]} ${className}`}
      {...props}
    />
  );
}

type ButtonTone = 'primary' | 'kids' | 'secondary' | 'danger';

const toneClass: Record<ButtonTone, string> = {
  primary: 'bg-indigo-600 active:bg-indigo-700',
  kids: 'bg-green-600 active:bg-green-700',
  secondary: 'bg-sand-100 border border-sand-200 active:bg-sand-200',
  danger: 'bg-clay-600',
};

export function Button({
  label,
  onPress,
  tone = 'primary',
  disabled = false,
  hint,
  large = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  tone?: ButtonTone;
  disabled?: boolean;
  hint?: string;
  large?: boolean;
  testID?: string;
}) {
  const textColor = tone === 'secondary' ? 'text-ink' : 'text-white';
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
      className={`${toneClass[tone]} ${large ? 'min-h-[72px] rounded-3xl' : 'min-h-[48px] rounded-2xl'} items-center justify-center px-5 ${disabled ? 'opacity-50' : ''}`}
    >
      <Text maxFontSizeMultiplier={2} className={`${textColor} font-semibold ${large ? 'text-2xl' : 'text-lg'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label?: string }) {
  const body = <View className="rounded-3xl bg-sand-100 dark:bg-indigo-700 p-5 gap-2">{children}</View>;
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="min-h-[48px]">
      {body}
    </Pressable>
  );
}
