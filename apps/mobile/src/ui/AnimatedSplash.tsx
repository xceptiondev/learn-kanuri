import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Logo } from './Logo';
import { WovenBand } from './Pattern';
import { colors } from './theme';

/** How long the logo stays on screen (ms). Long enough to read, short enough not to annoy. */
export const SPLASH_HOLD_MS = 1800;
export const SPLASH_FADE_MS = 350;

/**
 * Branded opening screen shown after Android's native launch screen (same
 * indigo background, so the hand-over is seamless). It sits on top of the app
 * while it loads, then fades away. Respects the phone's "reduce motion" setting.
 */
export function AnimatedSplash({ ready, tagline, onDone }: { ready: boolean; tagline: string; onDone: () => void }) {
  const [logo] = useState(() => new Animated.Value(0));
  const [text] = useState(() => new Animated.Value(0));
  const [out] = useState(() => new Animated.Value(1));
  const [reduceMotion, setReduceMotion] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduceMotion(v))
      .catch(() => undefined);
    Animated.sequence([
      Animated.timing(logo, { toValue: 1, duration: 600, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
      Animated.timing(text, { toValue: 1, duration: 400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => alive && setHeld(true), SPLASH_HOLD_MS);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [logo, text]);

  useEffect(() => {
    if (!held || !ready) return;
    Animated.timing(out, { toValue: 0, duration: SPLASH_FADE_MS, useNativeDriver: true }).start(({ finished }) => {
      if (finished) onDone();
    });
  }, [held, ready, out, onDone]);

  const scale = reduceMotion ? 1 : logo.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] });
  const lift = reduceMotion ? 0 : text.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity: out, zIndex: 10 }]}
      accessibilityViewIsModal
      accessibilityLabel="Learn Kanuri"
      testID="animated-splash"
    >
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" importantForAccessibility="no-hide-descendants">
        <Defs>
          <LinearGradient id="splash" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.indigo900} />
            <Stop offset="1" stopColor={colors.indigo950} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#splash)" />
      </Svg>
      <View style={styles.center}>
        <Animated.View style={{ opacity: logo, transform: [{ scale }] }}>
          <Logo size={148} variant="rounded" />
        </Animated.View>
        <Animated.View style={{ opacity: text, transform: [{ translateY: lift }], alignItems: 'center', gap: 8 }}>
          <Text maxFontSizeMultiplier={1.6} style={styles.name}>
            Learn Kanuri
          </Text>
          <Text maxFontSizeMultiplier={1.6} style={styles.tagline}>
            {tagline}
          </Text>
        </Animated.View>
      </View>
      <View style={styles.band}>
        <WovenBand width={220} height={12} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, paddingHorizontal: 32 },
  name: { fontFamily: 'NotoSans_700Bold', fontSize: 32, color: colors.sand50 },
  tagline: { fontFamily: 'NotoSans_400Regular', fontSize: 16, color: colors.sand200, textAlign: 'center' },
  band: { position: 'absolute', bottom: 64, left: 0, right: 0, alignItems: 'center' },
});
