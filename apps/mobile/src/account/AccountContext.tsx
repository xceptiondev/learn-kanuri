import type { SupabaseClient } from '@supabase/supabase-js';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { config } from '../config';
import { getSetting, setSetting } from '../db/schema';
import { useProfiles } from '../profiles/ProfileContext';
import { getSupabase } from './client';
import * as service from './service';
import { localExport, syncProfile } from './sync';

/** Which learner on this phone the account belongs to (one at a time). */
const LINKED = 'account.profile';
const LAST_SYNC = 'account.last_sync';
const AUTO_SYNC_GAP_MS = 5 * 60 * 1000;

export type SyncStatus = 'idle' | 'syncing' | 'done' | 'error';

interface AccountState {
  /** False in builds without an online backend: the account screens stay hidden. */
  available: boolean;
  /** The backend client (null without one). Row-level security limits what it can do. */
  client: SupabaseClient | null;
  userId: string | null;
  email: string | null;
  linkedProfileId: string | null;
  lastSync: number | null;
  status: SyncStatus;
  requestCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string, profileId: string) => Promise<void>;
  /** Signs in with the link from the email (until the email can show a code). */
  verifyLink: (link: string, profileId: string) => Promise<void>;
  syncNow: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  exportData: () => Promise<string>;
}

const AccountCtx = createContext<AccountState | null>(null);

export function AccountProvider({
  children,
  client: injected,
  projectUrl = config.supabase?.url,
}: {
  children: ReactNode;
  client?: SupabaseClient | null;
  /** The project the sign-in link must point to (tests pass their own). */
  projectUrl?: string;
}) {
  const db = useSQLiteContext();
  const { active, profiles, ready } = useProfiles();
  const client = useMemo(() => (injected === undefined ? getSupabase() : injected), [injected]);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [linkedProfileId, setLinked] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [status, setStatus] = useState<SyncStatus>('idle');
  const busy = useRef(false);

  useEffect(() => {
    let alive = true;
    void Promise.all([getSetting(db, LINKED), getSetting(db, LAST_SYNC)]).then(([p, t]) => {
      if (!alive) return;
      setLinked(p);
      setLastSync(t ? Number(t) : null);
    });
    if (!client) return () => {
      alive = false;
    };
    void client.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setUserId(data.session?.user.id ?? null);
      setEmail(data.session?.user.email ?? null);
    });
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      setEmail(session?.user.email ?? null);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [db, client]);

  const clearLink = useCallback(async () => {
    await db.runAsync('DELETE FROM app_settings WHERE key IN (?, ?)', LINKED, LAST_SYNC);
    setLinked(null);
    setLastSync(null);
    setStatus('idle');
  }, [db]);

  const signOut = useCallback(async () => {
    if (client) await client.auth.signOut({ scope: 'local' });
    setUserId(null);
    setEmail(null);
    await clearLink();
  }, [client, clearLink]);

  // If the linked learner was removed from this phone, sign the account out here too.
  useEffect(() => {
    if (ready && linkedProfileId && !profiles.some((p) => p.id === linkedProfileId)) void Promise.resolve().then(signOut);
  }, [ready, linkedProfileId, profiles, signOut]);

  const runSync = useCallback(async () => {
    if (!client || !userId || !linkedProfileId || busy.current) return;
    const learner = profiles.find((p) => p.id === linkedProfileId);
    if (!learner || learner.ageBand !== 'adult') return; // under-18 progress never leaves the phone
    busy.current = true;
    setStatus('syncing');
    try {
      await syncProfile(db, service.supabaseRemote(client, userId), linkedProfileId);
      const now = Date.now();
      await setSetting(db, LAST_SYNC, String(now));
      setLastSync(now);
      setStatus('done');
    } catch {
      setStatus('error'); // offline or server busy: progress stays safe on the phone; try again later
    } finally {
      busy.current = false;
    }
  }, [client, userId, linkedProfileId, profiles, db]);

  // Sync quietly when the linked learner opens the app or comes back to it.
  const lastSyncRef = useRef(lastSync);
  useEffect(() => {
    lastSyncRef.current = lastSync;
  }, [lastSync]);
  useEffect(() => {
    if (!userId || !linkedProfileId || active?.id !== linkedProfileId) return;
    const maybe = () => {
      const t = lastSyncRef.current;
      if (t === null || Date.now() - t > AUTO_SYNC_GAP_MS) void runSync();
    };
    maybe();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') maybe();
    });
    return () => sub.remove();
  }, [userId, linkedProfileId, active?.id, runSync]);

  const requestCode = useCallback(
    async (address: string) => {
      if (!client) throw new Error('Accounts are not available in this version');
      await service.requestCode(client, address);
    },
    [client],
  );

  const finishSignIn = useCallback(
    async (profileId: string, verify: (c: SupabaseClient) => Promise<string>) => {
      if (!client) throw new Error('Accounts are not available in this version');
      const learner = profiles.find((p) => p.id === profileId);
      if (!learner || learner.ageBand !== 'adult') throw new Error('Accounts are for adults only');
      const id = await verify(client);
      await service.setUpAccount(client, id);
      await setSetting(db, LINKED, profileId);
      setLinked(profileId);
      setUserId(id);
    },
    [client, profiles, db],
  );

  const verifyCode = useCallback(
    (address: string, code: string, profileId: string) => finishSignIn(profileId, (c) => service.verifyCode(c, address, code)),
    [finishSignIn],
  );

  const verifyLink = useCallback(
    (link: string, profileId: string) =>
      finishSignIn(profileId, (c) => service.verifyLink(c, link, projectUrl ?? 'https://invalid.local')),
    [finishSignIn, projectUrl],
  );

  const deleteAccount = useCallback(async () => {
    if (!client) return;
    await service.deleteAccount(client);
    setUserId(null);
    setEmail(null);
    await clearLink(); // progress stays on this phone
  }, [client, clearLink]);

  const exportData = useCallback(async () => {
    const profileId = linkedProfileId ?? active?.id ?? null;
    const onPhone = profileId ? await localExport(db, profileId) : null;
    const onServer = client && userId ? await service.serverExport(client, userId) : null;
    return JSON.stringify({ exported_at: new Date().toISOString(), app: 'Learn Kanuri', on_this_phone: onPhone, in_your_account: onServer }, null, 2);
  }, [db, client, userId, linkedProfileId, active?.id]);

  const value = useMemo<AccountState>(
    () => ({
      available: client !== null,
      client,
      userId,
      email,
      linkedProfileId,
      lastSync,
      status,
      requestCode,
      verifyCode,
      verifyLink,
      syncNow: runSync,
      signOut,
      deleteAccount,
      exportData,
    }),
    [client, userId, email, linkedProfileId, lastSync, status, requestCode, verifyCode, verifyLink, runSync, signOut, deleteAccount, exportData],
  );

  return <AccountCtx.Provider value={value}>{children}</AccountCtx.Provider>;
}

const OFFLINE_ONLY: AccountState = {
  available: false,
  client: null,
  userId: null,
  email: null,
  linkedProfileId: null,
  lastSync: null,
  status: 'idle',
  requestCode: async () => undefined,
  verifyCode: async () => undefined,
  verifyLink: async () => undefined,
  syncNow: async () => undefined,
  signOut: async () => undefined,
  deleteAccount: async () => undefined,
  exportData: async () => '{}',
};

/** Outside the provider (e.g. some tests) the app behaves as an offline-only build. */
export function useAccount(): AccountState {
  return useContext(AccountCtx) ?? OFFLINE_ONLY;
}
