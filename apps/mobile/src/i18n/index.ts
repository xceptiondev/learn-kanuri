import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';
import ha from './ha.json';

/**
 * UI languages: English and Hausa now, Kanuri later (SPEC §5).
 * ha.json is intentionally left with empty strings for a human translator to
 * fill: nothing is machine-translated. Empty strings fall back to English.
 */
export const SUPPORTED_LANGUAGES = ['en', 'ha'] as const;
export type UiLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function pickLanguage(saved: string | null, deviceCode: string | null | undefined): UiLanguage {
  const candidates = [saved, deviceCode];
  for (const c of candidates) {
    if (c && (SUPPORTED_LANGUAGES as readonly string[]).includes(c)) return c as UiLanguage;
  }
  return 'en';
}

export function initI18n(saved: string | null) {
  const device = getLocales()[0]?.languageCode ?? null;
  if (!i18n.isInitialized) {
    // eslint-disable-next-line import/no-named-as-default-member -- documented i18next API
    void i18n.use(initReactI18next).init({
      resources: { en: { translation: en }, ha: { translation: ha } },
      lng: pickLanguage(saved, device),
      fallbackLng: 'en',
      returnEmptyString: false,
      interpolation: { escapeValue: false }, // React Native renders text, not HTML
    });
  }
  return i18n;
}

export default i18n;
