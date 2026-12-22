/**
 * Design tokens: warm sand, deep indigo and Sahel green (SPEC §DESIGN).
 * Keep in sync with tailwind.config.js. Text/background pairs used in the
 * app are listed in TEXT_PAIRS and checked for WCAG 2.2 AA contrast in tests.
 */
export const colors = {
  sand50: '#FBF7F0',
  sand100: '#F4EBDD',
  sand200: '#E8D6BC',
  sand700: '#7A5A2E',
  sand900: '#3D2C14',
  indigo600: '#33408C',
  indigo700: '#28326E',
  indigo900: '#161C40',
  green600: '#2F6B3A',
  green700: '#24542D',
  clay600: '#A8432A',
  ink: '#1E1B16',
  inkMuted: '#5C5346',
  white: '#FFFFFF',
} as const;

export const MIN_TOUCH = 48; // dp, SPEC §5

/** [foreground, background, purpose] — every pair must reach 4.5:1. */
export const TEXT_PAIRS: [string, string, string][] = [
  [colors.ink, colors.sand50, 'body text on page'],
  [colors.inkMuted, colors.sand50, 'secondary text on page'],
  [colors.ink, colors.sand100, 'body text on card'],
  [colors.inkMuted, colors.sand100, 'secondary text on card'],
  [colors.white, colors.indigo600, 'primary button label'],
  [colors.white, colors.green600, 'kids button label'],
  [colors.white, colors.clay600, 'danger button label'],
  [colors.indigo700, colors.sand50, 'link text'],
  [colors.sand50, colors.indigo900, 'dark mode body text'],
  [colors.sand200, colors.indigo900, 'dark mode secondary text'],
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
