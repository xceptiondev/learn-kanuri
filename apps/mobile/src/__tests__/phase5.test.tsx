/**
 * Phase 5: optional adult accounts and two-way sync. The sync runs the app's
 * real SQL on real SQLite, against an in-memory server that enforces the same
 * own-rows rule as the database's row-level security.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Share } from 'react-native';

import { createTestDb } from '../test-utils/nodeSqlite';

const mockDb = createTestDb();
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

import { AccountProvider } from '../account/AccountContext';
import { chunkedStore, CHUNK } from '../account/secureStorage';
import { parseSignInLink, supabaseRemote } from '../account/service';
import { fromRemote, syncProfile } from '../account/sync';
import AccountScreen from '../app/account';
import { parseConfig } from '../config';
import { toggleSaved } from '../content/entries';
import { migrate } from '../db/schema';
import { initI18n } from '../i18n';
import type { LearnerProfile } from '../profiles/types';
import { FakeProfiles } from '../test-utils/fakeProfiles';
import { createFakeClient, createFakeServer } from '../test-utils/fakeSupabase';

type AnyDb = ReturnType<typeof createTestDb>;
const asClient = (c: unknown) => c as SupabaseClient;

const adult: LearnerProfile = { id: 'a1', nickname: 'Baba', avatar: 'sun', ageBand: 'adult', mode: 'reader', createdAt: 0 };
const teen: LearnerProfile = { id: 't1', nickname: 'Yana', avatar: 'moon', ageBand: 'teen', mode: 'teen', createdAt: 0 };

async function phone(profileId = 'a1'): Promise<AnyDb> {
  const db = createTestDb();
  await migrate(db as never);
  await db.runAsync(
    "INSERT INTO learner_profiles (id, nickname, avatar, age_band, mode, created_at) VALUES (?, 'Baba', 'sun', 'adult', 'reader', 0)",
    profileId,
  );
  return db;
}

async function signedInClient(server: ReturnType<typeof createFakeServer>, email = 'umar@example.com') {
  const c = createFakeClient(server);
  await c.auth.signInWithOtp({ email });
  const { data } = await c.auth.verifyOtp({ email, token: '123456' });
  return { client: c, userId: (data.user as { id: string }).id };
}

beforeAll(async () => {
  initI18n('en');
  await migrate(mockDb as never);
  await mockDb.runAsync(
    "INSERT INTO learner_profiles (id, nickname, avatar, age_band, mode, created_at) VALUES ('a1', 'Baba', 'sun', 'adult', 'reader', 0)",
  );
  await mockDb.runAsync(
    "INSERT INTO learner_profiles (id, nickname, avatar, age_band, mode, created_at) VALUES ('t1', 'Yana', 'moon', 'teen', 'teen', 0)",
  );
});

describe('secure session storage', () => {
  const memory = () => {
    const m = new Map<string, string>();
    return { m, backend: { get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: string) => void m.set(k, v), del: async (k: string) => void m.delete(k) } };
  };

  it('splits large values into chunks and reads them back', async () => {
    const { m, backend } = memory();
    const s = chunkedStore(backend);
    const big = 'x'.repeat(CHUNK * 2 + 10);
    await s.setItem('sb-ref-auth-token', big);
    expect(m.get('sb-ref-auth-token.n')).toBe('3');
    expect([...m.values()].every((v) => v.length <= CHUNK)).toBe(true);
    expect(await s.getItem('sb-ref-auth-token')).toBe(big);
  });

  it('leaves no old chunks behind and clears fully on sign-out', async () => {
    const { m, backend } = memory();
    const s = chunkedStore(backend);
    await s.setItem('k', 'y'.repeat(CHUNK * 3));
    await s.setItem('k', 'short');
    expect(await s.getItem('k')).toBe('short');
    expect(m.size).toBe(2);
    await s.removeItem('k');
    expect(m.size).toBe(0);
    expect(await s.getItem('k')).toBeNull();
  });

  it('treats a half-written value as signed out and refuses unsafe keys', async () => {
    const { m, backend } = memory();
    const s = chunkedStore(backend);
    await s.setItem('k', 'z'.repeat(CHUNK + 1));
    m.delete('k.1');
    expect(await s.getItem('k')).toBeNull();
    await expect(s.setItem('../etc', 'v')).rejects.toThrow('Unsupported storage key');
  });
});

describe('sign-in link from the standard email', () => {
  const project = 'https://fkeoekcwxglutuzzfixy.supabase.co';
  const hash = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f6071829';

  it('reads the Log In link for this project', () => {
    expect(
      parseSignInLink(` ${project}/auth/v1/verify?token=${hash}&type=magiclink&redirect_to=http://localhost:3000 `, project),
    ).toEqual({ tokenHash: hash, type: 'magiclink' });
    expect(parseSignInLink(`${project}/auth/v1/verify?token=${hash}&type=signup`, project)?.type).toBe('signup');
  });

  it('refuses links for other sites, other actions or odd tokens', () => {
    expect(parseSignInLink(`https://evil.example/auth/v1/verify?token=${hash}&type=magiclink`, project)).toBeNull();
    expect(parseSignInLink(`http://fkeoekcwxglutuzzfixy.supabase.co/auth/v1/verify?token=${hash}&type=magiclink`, project)).toBeNull();
    expect(parseSignInLink(`${project}/auth/v1/verify?token=${hash}&type=recovery`, project)).toBeNull();
    expect(parseSignInLink(`${project}/auth/v1/verify?token=short&type=magiclink`, project)).toBeNull();
    expect(parseSignInLink(`${project}/auth/v1/other?token=${hash}&type=magiclink`, project)).toBeNull();
    expect(parseSignInLink('not a link', project)).toBeNull();
  });
});

describe('config', () => {
  it('accepts the project URL as copied from the dashboard', () => {
    const c = parseConfig({
      EXPO_PUBLIC_SUPABASE_URL: 'https://fkeoekcwxglutuzzfixy.supabase.co/rest/v1/',
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    });
    expect(c.supabase?.url).toBe('https://fkeoekcwxglutuzzfixy.supabase.co');
  });
});

describe('sync', () => {
  it('records removed saved words so other phones hear about it', async () => {
    const db = await phone();
    await toggleSaved(db as never, 'a1', 'K0001', 1000);
    await toggleSaved(db as never, 'a1', 'K0001', 2000);
    expect(await db.getAllAsync('SELECT entry_id, removed_at FROM favourite_removals')).toEqual([{ entry_id: 'K0001', removed_at: 2000 }]);
    await toggleSaved(db as never, 'a1', 'K0001', 3000);
    expect(await db.getAllAsync('SELECT * FROM favourite_removals')).toEqual([]);
  });

  it('carries progress from one phone to another, both ways, without losing anything', async () => {
    const server = createFakeServer();
    const { client, userId } = await signedInClient(server);
    const remote = supabaseRemote(asClient(client), userId);
    const a = await phone();
    const b = await phone('b-profile'); // the same person, a different learner id on the other phone

    // Phone A: a lesson, a word under review, a saved word, points, a story.
    await a.runAsync("INSERT INTO lesson_progress VALUES ('a1', 'greetings-1', 2, 8, 1000)");
    await a.runAsync("INSERT INTO progress VALUES ('a1', 'K0001', 3, '2026-12-30', 5, 1, 5000)");
    await a.runAsync("INSERT INTO favourites VALUES ('a1', 'K0002', 1000)");
    await a.runAsync("INSERT INTO activity VALUES ('a1', '2026-12-26', 40)");
    await a.runAsync("INSERT INTO story_reads VALUES ('a1', 'S001', 4, 7000)");
    const first = await syncProfile(a as never, remote, 'a1');
    expect(first.pushed).toBe(5);

    // Phone B: older review of the same word, a better score, the saved word removed later, more points.
    await b.runAsync("INSERT INTO lesson_progress VALUES ('b-profile', 'greetings-1', 3, 10, 900)");
    await b.runAsync("INSERT INTO progress VALUES ('b-profile', 'K0001', 1, '2026-12-27', 1, 0, 4000)");
    await b.runAsync("INSERT INTO favourite_removals VALUES ('b-profile', 'K0002', 9000)");
    await b.runAsync("INSERT INTO activity VALUES ('b-profile', '2026-12-26', 60)");
    await b.runAsync("INSERT INTO story_reads VALUES ('b-profile', 'S001', 2, NULL)");
    await syncProfile(b as never, remote, 'b-profile');

    expect(await b.getFirstAsync("SELECT stars, best_score, completed_at FROM lesson_progress")).toEqual({ stars: 3, best_score: 10, completed_at: 1000 });
    expect(await b.getFirstAsync("SELECT box, last_seen FROM progress WHERE entry_id = 'K0001'")).toEqual({ box: 3, last_seen: 5000 });
    expect(await b.getAllAsync('SELECT * FROM favourites')).toEqual([]);
    expect(await b.getFirstAsync('SELECT xp FROM activity')).toEqual({ xp: 60 });
    expect(await b.getFirstAsync('SELECT last_line, finished_at FROM story_reads')).toEqual({ last_line: 4, finished_at: 7000 });

    // Back on phone A, B's improvements and the removal arrive.
    await syncProfile(a as never, remote, 'a1');
    expect(await a.getFirstAsync('SELECT stars, best_score FROM lesson_progress')).toEqual({ stars: 3, best_score: 10 });
    expect(await a.getAllAsync('SELECT * FROM favourites')).toEqual([]);
    expect(await a.getFirstAsync("SELECT removed_at FROM favourite_removals WHERE entry_id = 'K0002'")).toEqual({ removed_at: 9000 });
    expect(await a.getFirstAsync('SELECT xp FROM activity')).toEqual({ xp: 60 });

    // Nothing left to send once both agree.
    expect((await syncProfile(a as never, remote, 'a1')).pushed).toBe(0);
    expect((await syncProfile(b as never, remote, 'b-profile')).pushed).toBe(0);
  });

  it('keeps each person to their own rows', async () => {
    const server = createFakeServer();
    const one = await signedInClient(server, 'one@example.com');
    const two = await signedInClient(server, 'two@example.com');
    const a = await phone();
    await a.runAsync("INSERT INTO activity VALUES ('a1', '2026-12-26', 40)");
    await syncProfile(a as never, supabaseRemote(asClient(one.client), one.userId), 'a1');
    const other = await phone();
    await syncProfile(other as never, supabaseRemote(asClient(two.client), two.userId), 'a1');
    expect(await other.getAllAsync('SELECT * FROM activity')).toEqual([]);
    await expect(supabaseRemote(asClient(two.client), one.userId).push('sync_days', [{ day: '2026-12-27', xp: 1 }])).rejects.toThrow(
      /row-level security/,
    );
  });

  it('ignores malformed rows from the server', () => {
    const s = fromRemote({
      sync_lessons: [{ lesson_id: '<x>', stars: 2, best_score: 1, completed_at: '2026-12-26T00:00:00Z' }],
      sync_reviews: [{ entry_id: 'K1', box: 99, due_day: '2026-12-26', correct: -5, wrong: 0, last_seen: '2026-12-26T00:00:00Z' }],
      sync_saved: [{ entry_id: 'K2', deleted: false, changed_at: 'not a date' }],
      sync_days: [{ day: 'yesterday', xp: 10 }],
      sync_stories: [],
    });
    expect(s.lessons.size).toBe(0);
    expect(s.reviews.get('K1')).toMatchObject({ box: 6, correct: 0 });
    expect(s.saved.size).toBe(0);
    expect(s.days.size).toBe(0);
  });

  it('keeps progress on the phone when the network is down', async () => {
    const server = createFakeServer();
    const { client, userId } = await signedInClient(server);
    const a = await phone();
    await a.runAsync("INSERT INTO activity VALUES ('a1', '2026-12-26', 40)");
    server.offline = true;
    await expect(syncProfile(a as never, supabaseRemote(asClient(client), userId), 'a1')).rejects.toThrow();
    expect(await a.getFirstAsync('SELECT xp FROM activity')).toEqual({ xp: 40 });
  });
});

describe('account screen', () => {
  const routes = (profiles: LearnerProfile[], client: unknown) => ({
    _layout: () => (
      <FakeProfiles initial={profiles}>
        <AccountProvider client={client as SupabaseClient | null} projectUrl="https://proj.supabase.co">
          <Slot />
        </AccountProvider>
      </FakeProfiles>
    ),
    account: AccountScreen,
  });

  beforeEach(async () => {
    await mockDb.runAsync("DELETE FROM app_settings WHERE key LIKE 'account.%'");
  });

  it('is hidden in builds without an online backend', async () => {
    await renderRouter(routes([adult], null), { initialUrl: '/account' });
    expect(await screen.findByTestId('account-unavailable')).toBeTruthy();
  });

  it('is only for adults: teens see that their progress stays on the phone', async () => {
    await renderRouter(routes([teen], createFakeClient(createFakeServer())), { initialUrl: '/account' });
    expect(await screen.findByTestId('account-adults-only')).toBeTruthy();
    expect(screen.queryByTestId('account-email')).toBeNull();
  });

  it('signs an adult in with an emailed code, syncs, exports and deletes the account', async () => {
    const server = createFakeServer();
    const client = createFakeClient(server);
    await mockDb.runAsync("INSERT OR REPLACE INTO activity VALUES ('a1', '2026-12-26', 25)");
    await renderRouter(routes([adult], client), { initialUrl: '/account' });

    const send = await screen.findByTestId('account-send');
    await fireEvent.changeText(screen.getByTestId('account-email'), 'Umar@Example.com');
    expect(send.props.accessibilityState.disabled).toBe(true); // 18+ and agreement not ticked yet
    await fireEvent.press(screen.getByTestId('account-adult'));
    await fireEvent.press(screen.getByTestId('account-agree'));
    await fireEvent.press(screen.getByTestId('account-send'));
    expect(await screen.findByTestId('account-code-sent')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('account-code'), '000000');
    await fireEvent.press(screen.getByTestId('account-verify'));
    expect(await screen.findByText(/That code didn't work/)).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('account-code'), '123456');
    await fireEvent.press(screen.getByTestId('account-verify'));
    expect(await screen.findByTestId('account-status')).toBeTruthy();

    // Profile made with the 18+ confirmation only, consent recorded, progress uploaded.
    expect(server.rows('profiles')).toEqual([{ id: expect.any(String), adult_attested: true }]);
    expect(server.rows('consent_records').map((r) => r.consent)).toEqual(['terms_of_use', 'privacy_policy']);
    await waitFor(() => expect(server.rows('sync_days')).toEqual([expect.objectContaining({ day: '2026-12-26', xp: 25 })]));
    expect(await screen.findByText('Your progress is up to date.')).toBeTruthy();

    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await fireEvent.press(screen.getByTestId('account-download'));
    await waitFor(() => expect(share).toHaveBeenCalled());
    const exported = JSON.parse((share.mock.calls[0]?.[0] as { message: string }).message);
    expect(exported.in_your_account.account.email).toBe('umar@example.com');
    expect(exported.on_this_phone.sync_days).toEqual([{ day: '2026-12-26', xp: 25 }]);

    await fireEvent.press(screen.getByTestId('account-delete'));
    await act(async () => {
      await fireEvent.press(screen.getByTestId('account-delete-yes'));
    });
    expect(await screen.findByTestId('account-email')).toBeTruthy(); // signed out
    expect(server.rows('sync_days')).toEqual([]);
    expect(server.rows('profiles')).toEqual([]);
    expect(await mockDb.getFirstAsync("SELECT xp FROM activity WHERE profile_id = 'a1'")).toEqual({ xp: 25 }); // still on the phone
  });

  it('signs in with the pasted Log In link when the email has no code', async () => {
    const server = createFakeServer();
    const client = createFakeClient(server);
    await renderRouter(routes([adult], client), { initialUrl: '/account' });
    await fireEvent.changeText(await screen.findByTestId('account-email'), 'umar@example.com');
    await fireEvent.press(screen.getByTestId('account-adult'));
    await fireEvent.press(screen.getByTestId('account-agree'));
    await fireEvent.press(screen.getByTestId('account-send'));
    await screen.findByTestId('account-code-sent');
    const [hash] = [...server.sentLinks.keys()];

    await fireEvent.changeText(screen.getByTestId('account-link'), `https://elsewhere.example/auth/v1/verify?token=${hash}&type=magiclink`);
    await fireEvent.press(screen.getByTestId('account-verify-link'));
    expect(await screen.findByText(/That link didn't work/)).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('account-link'), `https://proj.supabase.co/auth/v1/verify?token=${hash}&type=magiclink&redirect_to=http://localhost:3000`);
    await fireEvent.press(screen.getByTestId('account-verify-link'));
    expect(await screen.findByTestId('account-status')).toBeTruthy();
    expect(server.rows('profiles')).toHaveLength(1);
  });
});
