import { parseConfig } from '../config';

describe('build config (Twelve-Factor III)', () => {
  test('defaults: no ads, fully offline', () => {
    expect(parseConfig({})).toEqual({ adsEnabled: false, supabase: null, legalUrl: 'https://xceptiondev.github.io/learn-kanuri' });
  });

  test('reads a complete online config', () => {
    const c = parseConfig({
      EXPO_PUBLIC_ADS_ENABLED: 'true',
      EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_xyz',
    });
    expect(c).toEqual({ adsEnabled: true, supabase: { url: 'https://abc.supabase.co', publishableKey: 'sb_publishable_xyz' }, legalUrl: 'https://xceptiondev.github.io/learn-kanuri' });
  });

  test('refuses a server secret in a public variable', () => {
    expect(() =>
      parseConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_oops' }),
    ).toThrow(/server secret/);
    expect(() =>
      parseConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'eyJhbGciOi.legacy' }),
    ).toThrow(/server secret/);
  });

  test('refuses plain http and half-set backends', () => {
    expect(() => parseConfig({ EXPO_PUBLIC_SUPABASE_URL: 'http://abc.supabase.co', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' })).toThrow();
    expect(() => parseConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' })).toThrow(/together/);
  });

  test('rejects typos in flags instead of guessing', () => {
    expect(() => parseConfig({ EXPO_PUBLIC_ADS_ENABLED: 'yes' })).toThrow();
  });
});
