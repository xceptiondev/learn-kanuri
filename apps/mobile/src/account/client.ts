import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { config } from '../config';
import { chunkedStore } from './secureStorage';

let client: SupabaseClient | null | undefined;

/**
 * The Supabase client, or null in builds without an online backend. Only the
 * public URL and publishable key are used; what each person may read or write
 * is decided by row-level security on the server.
 */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  if (!config.supabase) {
    client = null;
    return client;
  }
  client = createClient(config.supabase.url, config.supabase.publishableKey, {
    auth: {
      storage: Platform.OS === 'web' ? undefined : chunkedStore(),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    global: { headers: { 'X-Client-Info': 'learn-kanuri-app' } },
  });
  // Refresh the session only while the app is on screen.
  const c = client;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void c.auth.startAutoRefresh();
    else void c.auth.stopAutoRefresh();
  });
  return client;
}

/** For tests only. */
export function setSupabaseForTests(c: SupabaseClient | null | undefined): void {
  client = c;
}
