/** @type {import('tailwindcss').Config} */
// Colour tokens mirror src/ui/theme.ts. Contrast pairs are checked in
// src/ui/__tests__/contrast.test.ts against WCAG 2.2 AA (4.5:1 for text).
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'media', // follow the phone's light/dark setting (same source as usePalette)
  theme: {
    extend: {
      colors: {
        sand: { 50: '#FBF7F0', 100: '#F4EBDD', 200: '#E8D6BC', 700: '#7A5A2E', 900: '#3D2C14' },
        indigo: { 500: '#4453A8', 600: '#33408C', 700: '#28326E', 800: '#1F2756', 900: '#161C40', 950: '#0F1430' },
        gold: { 400: '#E6BE6A', 500: '#D9A441' },
        green: { 600: '#2F6B3A', 700: '#24542D' },
        clay: { 600: '#A8432A' },
        ink: { DEFAULT: '#1E1B16', muted: '#5C5346' },
      },
      fontFamily: {
        sans: ['NotoSans_400Regular'],
        semibold: ['NotoSans_600SemiBold'],
        bold: ['NotoSans_700Bold'],
        ajami: ['NotoNaskhArabic_400Regular'],
      },
    },
  },
  plugins: [],
};
