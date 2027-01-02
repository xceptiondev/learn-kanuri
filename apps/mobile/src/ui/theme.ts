import { useColorScheme } from 'react-native';

/**
 * Design tokens: warm sand, deep indigo, Sahel gold and green (SPEC §DESIGN).
 * Keep in sync with tailwind.config.js. Text/background pairs used in the
 * app are listed in TEXT_PAIRS and checked for WCAG 2.2 AA contrast in tests.
 */
export const colors = {
  sand50: '#FBF7F0',
  sand100: '#F4EBDD',
  sand200: '#E8D6BC',
  sand700: '#7A5A2E',
  sand900: '#3D2C14',
  indigo500: '#4453A8',
  indigo600: '#33408C',
  indigo700: '#28326E',
  indigo800: '#1F2756',
  indigo900: '#161C40',
  indigo950: '#0F1430',
  gold400: '#E6BE6A',
  gold500: '#D9A441',
  /** Darker gold for icons on light backgrounds: 4:1 contrast (gold-500 is only 2.1:1). */
  goldDeep: '#A0701A',
  green600: '#2F6B3A',
  green700: '#24542D',
  clay600: '#A8432A',
  ink: '#1E1B16',
  inkMuted: '#5C5346',
  white: '#FFFFFF',
} as const;

export interface Palette {
  scheme: 'light' | 'dark';
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  /** Input hints: clearly dimmer than typed text, still AA. */
  placeholder: string;
  primary: string;
  onPrimary: string;
  accent: string;
  tabBar: string;
  tabActive: string;
  tabInactive: string;
  heroFrom: string;
  heroTo: string;
}

export const palettes: Record<'light' | 'dark', Palette> = {
  light: {
    scheme: 'light',
    bg: colors.sand50,
    surface: colors.white,
    surfaceAlt: colors.sand100,
    border: colors.sand200,
    text: colors.ink,
    textMuted: colors.inkMuted,
    placeholder: '#7A6E5D',
    primary: colors.indigo600,
    onPrimary: colors.white,
    accent: colors.goldDeep,
    tabBar: colors.white,
    tabActive: colors.indigo600,
    tabInactive: colors.inkMuted,
    heroFrom: colors.indigo600,
    heroTo: colors.indigo900,
  },
  dark: {
    scheme: 'dark',
    bg: colors.indigo950,
    surface: colors.indigo800,
    surfaceAlt: colors.indigo700,
    border: '#323C78',
    text: colors.sand50,
    textMuted: colors.sand200,
    placeholder: '#9AA1CC',
    primary: colors.gold500,
    onPrimary: colors.indigo950,
    accent: colors.gold400,
    tabBar: colors.indigo900,
    tabActive: colors.gold400,
    tabInactive: colors.sand200,
    heroFrom: colors.indigo600,
    heroTo: colors.indigo900,
  },
};

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? palettes.dark : palettes.light;
}

export const MIN_TOUCH = 48; // dp, SPEC §5

/** [foreground, background, purpose] — every pair must reach 4.5:1. */
export const TEXT_PAIRS: [string, string, string][] = [
  [colors.sand100, colors.clay600, 'kids word card: English on clay'],
  [colors.sand100, colors.green600, 'kids word card: English on green'],
  [colors.sand100, colors.indigo600, 'kids word card: English on indigo'],
  [colors.sand50, colors.green600, 'phrase tag'],
  [colors.indigo950, colors.gold500, 'listen button'],
  ['#7A6E5D', colors.sand50, 'light: input placeholder'],
  ['#9AA1CC', colors.indigo900, 'dark: input placeholder'],
  [colors.ink, colors.sand50, 'light: body text on page'],
  [colors.inkMuted, colors.sand50, 'light: secondary text on page'],
  [colors.ink, colors.white, 'light: body text on card'],
  [colors.inkMuted, colors.white, 'light: secondary text on card'],
  [colors.ink, colors.sand100, 'light: text on tinted card'],
  [colors.white, colors.indigo600, 'light: primary button label'],
  [colors.indigo600, colors.white, 'light: active tab label'],
  [colors.inkMuted, colors.white, 'light: inactive tab label'],
  [colors.white, colors.green600, 'kids button label'],
  [colors.white, colors.clay600, 'danger button label'],
  [colors.sand50, colors.indigo600, 'hero text (top of gradient)'],
  [colors.sand200, colors.indigo600, 'hero secondary text'],
  [colors.indigo950, colors.gold500, 'text on gold badge / dark primary button'],
  [colors.sand50, colors.indigo950, 'dark: body text on page'],
  [colors.sand200, colors.indigo950, 'dark: secondary text on page'],
  [colors.sand50, colors.indigo800, 'dark: text on card'],
  [colors.sand200, colors.indigo800, 'dark: secondary text on card'],
  [colors.gold400, colors.indigo900, 'dark: active tab label'],
  [colors.sand200, colors.indigo900, 'dark: inactive tab label'],
];

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(fg: string, bg: string): number {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}
