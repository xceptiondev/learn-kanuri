import { z } from 'zod';

/**
 * Build-time configuration (Twelve-Factor III: config lives in the environment,
 * not in code). Values come from EAS build profiles / CI secrets / a local
 * `.env` file and are inlined into the app bundle by Expo at build time.
 *
 * EVERYTHING HERE IS PUBLIC: anyone can unzip the APK and read it. Only
 * publishable values belong here. Server secrets (Supabase secret or
 * service_role keys, AdMob account credentials, signing keys) never do — they
 * live in GitHub/EAS secrets and server-side functions only.
 */
const boolFlag = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => v === 'true');

const SERVER_SECRET = /^(sb_secret_|eyJ)/; // Supabase secret keys and legacy JWT keys (anon/service_role)

const schema = z.object({
  EXPO_PUBLIC_ADS_ENABLED: boolFlag,
  EXPO_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https$/ }).optional(),
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .refine((v) => !SERVER_SECRET.test(v), 'A server secret was put in a public variable. Remove it and rotate the key.')
    .refine((v) => v.startsWith('sb_publishable_'), 'Expected a Supabase publishable key (sb_publishable_…).')
    .optional(),
  EXPO_PUBLIC_LEGAL_URL: z.url({ protocol: /^https$/ }).optional(),
});

/** Where the privacy policy, terms and account-deletion pages live (the staff website's address). */
export const DEFAULT_LEGAL_URL = 'https://xceptiondev.github.io/learn-kanuri';

export interface AppConfig {
  adsEnabled: boolean;
  /** Set for builds that offer optional adult accounts (Phase 5); the app works fully offline without it. */
  supabase: { url: string; publishableKey: string } | null;
  /** Base address of the public privacy, terms and deletion pages. */
  legalUrl: string;
}

type RawEnv = Partial<Record<keyof z.input<typeof schema>, string>>;

/** Validates raw environment values. Throws with a clear message on a bad build. */
export function parseConfig(env: RawEnv): AppConfig {
  const blank = (v: string | undefined) => (v === undefined || v.trim() === '' ? undefined : v.trim());
  const e = schema.parse({
    EXPO_PUBLIC_ADS_ENABLED: blank(env.EXPO_PUBLIC_ADS_ENABLED),
    EXPO_PUBLIC_SUPABASE_URL: blank(env.EXPO_PUBLIC_SUPABASE_URL),
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: blank(env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
    EXPO_PUBLIC_LEGAL_URL: blank(env.EXPO_PUBLIC_LEGAL_URL),
  });
  // Accept the project URL with or without an API path (…/rest/v1/) or trailing slash.
  const url = e.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/(rest|auth)\/v1\/?$/, '').replace(/\/+$/, '');
  if (url !== undefined && /[?#]/.test(url)) throw new Error('Supabase URL must not carry a query or fragment.');
  const key = e.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if ((url === undefined) !== (key === undefined)) {
    throw new Error('Supabase URL and publishable key must be set together.');
  }
  return {
    adsEnabled: e.EXPO_PUBLIC_ADS_ENABLED,
    supabase: url && key ? { url, publishableKey: key } : null,
    legalUrl: (e.EXPO_PUBLIC_LEGAL_URL ?? DEFAULT_LEGAL_URL).replace(/\/+$/, ''),
  };
}

// Each variable is referenced by its full literal name so Expo can inline it.
export const config: AppConfig = parseConfig({
  EXPO_PUBLIC_ADS_ENABLED: process.env.EXPO_PUBLIC_ADS_ENABLED,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  EXPO_PUBLIC_LEGAL_URL: process.env.EXPO_PUBLIC_LEGAL_URL,
});
