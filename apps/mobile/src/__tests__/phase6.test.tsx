/**
 * Phase 6 (app side): listening to, reporting and hiding community
 * recordings, and recording a word. The server is the in-memory stand-in
 * that applies the same visibility rules as the real database.
 */
import { createHash } from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

import { createTestDb } from '../test-utils/nodeSqlite';

const mockDb = createTestDb();
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: async (_a: string, t: string) => require('node:crypto').createHash('sha256').update(t, 'utf8').digest('hex'),
  randomUUID: () => '0f0e0d0c-0b0a-4908-8706-050403020100',
  getRandomValues: (a: Uint8Array) => a,
}));
jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn() } }));
jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    async arrayBuffer() {
      return new ArrayBuffer(4000);
    }
  },
}));
jest.mock('../content/manifest', () => ({ BUNDLED_PACK_MANIFEST: { version: 1, sha256: 'x' }, BUNDLED_PACK_ASSET: 1 }));

import { AccountProvider } from '../account/AccountContext';
import EntryScreen from '../app/entry/[id]';
import RecordScreen from '../app/record/[id]';
import { CONTRIBUTOR_AGREEMENT_VERSION } from '../community/api';
import { loadPackText } from '../content/loader';
import { migrate } from '../db/schema';
import { initI18n } from '../i18n';
import type { LearnerProfile } from '../profiles/types';
import { FakeProfiles } from '../test-utils/fakeProfiles';
import { createFakeClient, createFakeServer, type FakeServer } from '../test-utils/fakeSupabase';

// Test strings only — not Kanuri.
const PACK = {
  format: 'learn-kanuri-pack',
  version: 6,
  entries: [
    { id: 'W1', kind: 'word', kanuri: 'Wordtest', english: 'water', source: 's', licence: 'l' },
    { id: 'W2', kind: 'word', kanuri: '[KANURI: not checked yet]', english: 'fire', source: 's', licence: 'l' },
  ],
  stories: [],
};
const adult: LearnerProfile = { id: 'a1', nickname: 'Baba', avatar: 'sun', ageBand: 'adult', mode: 'reader', createdAt: 0 };
const child: LearnerProfile = { id: 'c1', nickname: 'Ami', avatar: 'star', ageBand: 'kids', mode: 'kids', createdAt: 0 };
const EVE = '00000000-0000-0000-0000-0000000000e0';

function seedClips(server: FakeServer) {
  server.rows('audio_clips').push(
    { id: '11111111-1111-4111-8111-111111111111', entry_id: 'W1', storage_path: 'community/W1/a.m4a', contributor_credit: 'Aisha', duration_ms: 2000, is_community: true, status: 'published', contributor_id: EVE },
    { id: '22222222-2222-4222-8222-222222222222', entry_id: 'W1', storage_path: 'community/W1/b.m4a', contributor_credit: null, duration_ms: 2000, is_community: true, status: 'published', contributor_id: 'someone-else' },
    { id: '33333333-3333-4333-8333-333333333333', entry_id: 'W1', storage_path: 'community/W1/c.m4a', contributor_credit: 'Pending', duration_ms: 2000, is_community: true, status: 'draft', contributor_id: EVE },
  );
  server.rows('app_config').push({ key: 'community_uploads', value: true });
}

async function signIn(client: ReturnType<typeof createFakeClient>, server: FakeServer) {
  await client.auth.signInWithOtp({ email: 'umar@example.com' });
  await client.auth.verifyOtp({ email: 'umar@example.com', token: '123456' });
  const id = server.emails.get('umar@example.com') as string;
  server.rows('profiles').push({ id, adult_attested: true, display_name: null });
  await mockDb.runAsync("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('account.profile', 'a1')");
  await mockDb.runAsync("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('account.last_sync', ?)", String(Date.now()));
  return id;
}

const routes = (profiles: LearnerProfile[], client: unknown) => ({
  _layout: () => (
    <FakeProfiles initial={profiles}>
      <AccountProvider client={client as SupabaseClient | null} projectUrl="https://proj.supabase.co">
        <Slot />
      </AccountProvider>
    </FakeProfiles>
  ),
  'entry/[id]': EntryScreen,
  'record/[id]': RecordScreen,
});

beforeAll(async () => {
  initI18n('en');
  await migrate(mockDb as never);
  const text = JSON.stringify(PACK);
  await loadPackText(mockDb as never, text, { version: 6, sha256: createHash('sha256').update(text, 'utf8').digest('hex') });
  for (const p of [adult, child]) {
    await mockDb.runAsync('INSERT INTO learner_profiles (id, nickname, avatar, age_band, mode, created_at) VALUES (?, ?, ?, ?, ?, 0)', p.id, p.nickname, p.avatar, p.ageBand, p.mode);
  }
});
beforeEach(async () => {
  await mockDb.runAsync('DELETE FROM hidden_clips');
  await mockDb.runAsync("DELETE FROM app_settings WHERE key LIKE 'account.%'");
});

describe('listening to community recordings', () => {
  it('shows approved recordings only, by credit name, never by account', async () => {
    const server = createFakeServer();
    seedClips(server);
    await renderRouter(routes([adult], createFakeClient(server)), { initialUrl: '/entry/W1' });
    expect(await screen.findByText('Recorded by Aisha')).toBeTruthy();
    expect(screen.getByText('Community recording 2')).toBeTruthy();
    expect(screen.queryByText('Recorded by Pending')).toBeNull(); // not approved yet
  });

  it('is not shown in Kids mode', async () => {
    const server = createFakeServer();
    seedClips(server);
    await renderRouter(routes([child], createFakeClient(server)), { initialUrl: '/entry/W1' });
    await screen.findByTestId('entry-kanuri');
    expect(screen.queryByTestId('community-clips')).toBeNull();
  });

  it('lets anyone hide a recording on their phone, without an account', async () => {
    const server = createFakeServer();
    seedClips(server);
    await renderRouter(routes([adult], createFakeClient(server)), { initialUrl: '/entry/W1' });
    await fireEvent.press(await screen.findByTestId('clip-more-11111111-1111-4111-8111-111111111111'));
    expect(screen.queryByTestId('clip-report-11111111-1111-4111-8111-111111111111')).toBeNull(); // reporting needs an account
    await fireEvent.press(screen.getByTestId('clip-hide-11111111-1111-4111-8111-111111111111'));
    await waitFor(() => expect(screen.queryByText('Recorded by Aisha')).toBeNull());
    expect(await mockDb.getAllAsync('SELECT clip_id FROM hidden_clips')).toEqual([{ clip_id: '11111111-1111-4111-8111-111111111111' }]);
  });

  it('lets a signed-in adult report a recording, which hides it at once for child safety', async () => {
    const server = createFakeServer();
    seedClips(server);
    const client = createFakeClient(server);
    await signIn(client, server);
    await renderRouter(routes([adult], client), { initialUrl: '/entry/W1' });
    await fireEvent.press(await screen.findByTestId('clip-more-11111111-1111-4111-8111-111111111111'));
    await fireEvent.press(screen.getByTestId('clip-report-11111111-1111-4111-8111-111111111111'));
    await fireEvent.press(screen.getByTestId('report-child_safety'));
    expect(await screen.findByText('Thank you. A reviewer will check it.')).toBeTruthy();
    expect(server.rows('reports')).toEqual([expect.objectContaining({ reason: 'child_safety', clip_id: '11111111-1111-4111-8111-111111111111' })]);
    await waitFor(() => expect(screen.queryByText('Recorded by Aisha')).toBeNull());
  });

  it('lets a signed-in adult stop hearing someone, without learning who they are', async () => {
    const server = createFakeServer();
    seedClips(server);
    const client = createFakeClient(server);
    await signIn(client, server);
    await renderRouter(routes([adult], client), { initialUrl: '/entry/W1' });
    await fireEvent.press(await screen.findByTestId('clip-more-11111111-1111-4111-8111-111111111111'));
    await fireEvent.press(screen.getByTestId('clip-block-11111111-1111-4111-8111-111111111111'));
    expect(await screen.findByText("You won't hear this person's recordings again.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Recorded by Aisha')).toBeNull());
    expect(screen.getByText('Community recording 1')).toBeTruthy();
  });
});

describe('recording a word', () => {
  it('asks to sign in first', async () => {
    const server = createFakeServer();
    await renderRouter(routes([adult], createFakeClient(server)), { initialUrl: '/record/W1' });
    expect(await screen.findByTestId('record-sign-in')).toBeTruthy();
  });

  it('waits for checked Kanuri unless you are staff', async () => {
    const server = createFakeServer();
    seedClips(server);
    const client = createFakeClient(server);
    await signIn(client, server);
    await renderRouter(routes([adult], client), { initialUrl: '/record/W2' });
    expect(await screen.findByTestId('record-not-ready')).toBeTruthy();
  });

  it('respects the off switch', async () => {
    const server = createFakeServer();
    const client = createFakeClient(server);
    await signIn(client, server);
    server.rows('app_config').push({ key: 'community_uploads', value: false });
    await renderRouter(routes([adult], client), { initialUrl: '/record/W1' });
    expect(await screen.findByTestId('record-paused')).toBeTruthy();
  });

  it('agreement, record, listen back and send for review', async () => {
    const server = createFakeServer();
    seedClips(server);
    const client = createFakeClient(server);
    const userId = await signIn(client, server);
    await renderRouter(routes([adult], client), { initialUrl: '/record/W1' });

    // The agreement comes first, with an optional credit name.
    expect(await screen.findByTestId('record-agreement')).toBeTruthy();
    expect(screen.getByTestId('record-accept').props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId('record-credit'), 'Aisha, Maiduguri');
    await fireEvent.press(screen.getByTestId('record-agree'));
    await fireEvent.press(screen.getByTestId('record-accept'));
    expect(await screen.findByTestId('record-kanuri')).toBeTruthy();
    expect(server.rows('consent_records').map((c) => [c.consent, c.document_version])).toEqual([
      ['contributor_agreement', CONTRIBUTOR_AGREEMENT_VERSION],
      ['contributor_credit', CONTRIBUTOR_AGREEMENT_VERSION],
    ]);
    expect(server.rows('profiles')[0]?.display_name).toBe('Aisha, Maiduguri');

    await fireEvent.press(screen.getByTestId('record-start'));
    await fireEvent.press(await screen.findByTestId('record-stop'));
    expect(await screen.findByTestId('record-playback')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('record-send'));
    expect(await screen.findByTestId('record-sent')).toBeTruthy();

    expect(server.rows('storage.objects')).toEqual([
      { bucket_id: 'submissions', name: `${userId}/0f0e0d0c-0b0a-4908-8706-050403020100.m4a`, owner_id: userId, size: 4000 },
    ]);
    expect(server.rows('submissions')).toEqual([
      expect.objectContaining({ entry_id: 'W1', status: 'pending', duration_ms: 2400, credit_opt_in: true, user_id: userId }),
    ]);
  });

  it('refuses a recording that is too short', async () => {
    const server = createFakeServer();
    seedClips(server);
    const client = createFakeClient(server);
    const userId = await signIn(client, server);
    server.rows('consent_records').push({ user_id: userId, consent: 'contributor_agreement', document_version: CONTRIBUTOR_AGREEMENT_VERSION, granted: true });
    const audio = jest.requireMock('expo-audio').__recorder as { __durationMs: number };
    audio.__durationMs = 200;
    await renderRouter(routes([adult], client), { initialUrl: '/record/W1' });
    await fireEvent.press(await screen.findByTestId('record-start'));
    await fireEvent.press(await screen.findByTestId('record-stop'));
    expect(await screen.findByText(/too short/)).toBeTruthy();
    expect(server.rows('submissions')).toEqual([]);
    audio.__durationMs = 2400;
  });
});
