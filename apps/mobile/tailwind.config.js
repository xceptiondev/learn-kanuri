/** @type {import('tailwindcss').Config} */
// Colour tokens mirror src/ui/theme.ts. Contrast pairs are checked in
// src/ui/__tests__/contrast.test.ts against WCAG 2.2 AA (4.5:1 for text).
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        sand: { 50: '#FBF7F0', 100: '#F4EBDD', 200: '#E8D6BC', 700: '#7A5A2E', 900: '#3D2C14' },
        indigo: { 600: '#33408C', 700: '#28326E', 900: '#161C40' },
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
