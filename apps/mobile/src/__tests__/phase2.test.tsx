/**
 * Phase 2 screens with the real navigator over a real SQLite database:
 * search → open a word → save it → find it under Saved; listening; kids cards.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter, testRouter } from 'expo-router/testing-library';
import { createHash } from 'node:crypto';

import { createTestDb } from '../test-utils/nodeSqlite';

const mockDb = createTestDb();
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: async (_a: string, t: string) => require('node:crypto').createHash('sha256').update(t, 'utf8').digest('hex'),
  randomUUID: () => require('node:crypto').randomUUID(),
  getRandomValues: (a: Uint8Array) => a,
}));
jest.mock('expo-asset', () => ({ Asset: { fromModule: jest.fn() } }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('../content/manifest', () => ({ BUNDLED_PACK_MANIFEST: { version: 1, sha256: 'x' }, BUNDLED_PACK_ASSET: 1 }));
// One recording "ships" with the app in this test: T1.m4a.
jest.mock('../audio/assets', () => ({ AUDIO_ASSETS: { 'T1.m4a': 101 } }));

import MainLayout from '../app/(main)/_layout';
import Dictionary from '../app/(main)/dictionary';
import MainHome from '../app/(main)/index';
import Learn from '../app/(main)/learn';
import Phrases from '../app/(main)/phrases';
import ProfileTab from '../app/(main)/profile';
import EntryScreen from '../app/entry/[id]';
import KidsLayout from '../app/kids/_layout';
import KidsHome from '../app/kids/index';
import KidsWords from '../app/kids/words';
import { loadPackText } from '../content/loader';
import { migrate } from '../db/schema';
import { initI18n } from '../i18n';
import { RootNavigator } from '../navigation/RootNavigator';
import type { LearnerProfile } from '../profiles/types';
import { FakeProfiles } from '../test-utils/fakeProfiles';

// Test strings only — not Kanuri.
const PACK = {
  format: 'learn-kanuri-pack',
  version: 3,
  entries: [
    { id: 'T1', kind: 'word', category: 'food', kanuri: 'Kǝtǝst', english: 'water', hausa: 'ruwa', audio: 'T1.m4a', exampleKanuri: 'Example line', exampleEnglish: 'Example meaning', source: 's', licence: 'l' },
    { id: 'T2', kind: 'word', category: 'family', kanuri: '[KANURI: mother]', english: 'mother', source: 's', licence: 'l' },
    { id: 'T3', kind: 'phrase', category: 'market', kanuri: 'Phrasetest', english: 'how much?', source: 's', licence: 'l' },
  ],
};

const adult: LearnerProfile = { id: 'a1', nickname: 'Baba', avatar: 'sun', ageBand: 'adult', mode: 'newcomer', createdAt: 0 };
const child: LearnerProfile = { id: 'c1', nickname: 'Ami', avatar: 'star', ageBand: 'kids', mode: 'kids', createdAt: 0 };

const routes = (profiles: LearnerProfile[]) => ({
  _layout: () => (
    <FakeProfiles initial={profiles}>
      <RootNavigator />
    </FakeProfiles>
  ),
  '(main)/_layout': MainLayout,
  '(main)/index': MainHome,
  '(main)/learn': Learn,
  '(main)/dictionary': Dictionary,
  '(main)/phrases': Phrases,
  '(main)/profile': ProfileTab,
  'entry/[id]': EntryScreen,
  'kids/_layout': KidsLayout,
  'kids/index': KidsHome,
  'kids/words': KidsWords,
});

beforeAll(async () => {
  initI18n('en');
  await migrate(mockDb as never);
  const text = JSON.stringify(PACK);
  await loadPackText(mockDb as never, text, { version: 3, sha256: createHash('sha256').update(text, 'utf8').digest('hex') });
  for (const p of [adult, child]) {
    await mockDb.runAsync(
      'INSERT INTO learner_profiles (id, nickname, avatar, age_band, mode, created_at) VALUES (?, ?, ?, ?, ?, 0)',
      p.id,
      p.nickname,
      p.avatar,
      p.ageBand,
      p.mode,
    );
  }
});
afterEach(async () => {
  await mockDb.runAsync('DELETE FROM favourites');
});

test('search forgives special letters, opens the word, and saves it for this learner', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/dictionary' });
  await screen.findByTestId('entry-T1');
  expect(screen.queryByTestId('entry-T3')).toBeNull(); // phrases are not in the word list…

  await fireEvent.changeText(screen.getByTestId('dictionary-search'), 'ketest'); // typed without ǝ
  await waitFor(() => expect(screen.queryByTestId('entry-T2')).toBeNull(), { timeout: 2000 });
  await fireEvent.press(screen.getByTestId('entry-T1'));
  expect(screen).toHavePathname('/entry/T1');
  expect(await screen.findByText('Kǝtǝst')).toBeTruthy();
  expect(screen.getByText('ruwa')).toBeTruthy();
  expect(screen.getByText('Example line')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('save-entry'));
  await waitFor(() => expect(screen.getByLabelText('Remove from saved')).toBeTruthy());

  await act(() => testRouter.back());
  await fireEvent.press(screen.getByTestId('chip-saved'));
  await fireEvent.changeText(screen.getByTestId('dictionary-search'), '');
  await waitFor(() => expect(screen.queryByTestId('entry-T2')).toBeNull(), { timeout: 2000 });
  expect(screen.getByTestId('entry-T1')).toBeTruthy();
});

test('…but search covers phrases too', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/dictionary' });
  await fireEvent.changeText(await screen.findByTestId('dictionary-search'), 'how much');
  expect(await screen.findByTestId('entry-T3', {}, { timeout: 2000 })).toBeTruthy();
});

test('a word with a recording plays it; one without says the recording is coming', async () => {
  const audio = jest.requireMock('expo-audio') as { __player: { play: jest.Mock; seekTo: jest.Mock } };
  await renderRouter(routes([adult]), { initialUrl: '/entry/T1' });
  await fireEvent.press(await screen.findByTestId('listen'));
  expect(audio.__player.seekTo).toHaveBeenCalledWith(0);
  expect(audio.__player.play).toHaveBeenCalled();
});

test('a word without a recording says so, and a placeholder is never shown as Kanuri', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/entry/T2' });
  expect(await screen.findByText('The Kanuri for this is being checked by language reviewers.')).toBeTruthy();
  expect(screen.getByLabelText('Recording coming soon')).toBeTruthy();
  expect(screen.queryByText('[KANURI: mother]')).toBeNull(); // placeholders are never shown as Kanuri
});

test('an unknown word id shows a friendly page', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/entry/NOPE' });
  expect((await screen.findAllByText('Word not found')).length).toBeGreaterThan(0);
  expect(screen.getByText('It may have been removed in a content update.')).toBeTruthy();
});

test('phrasebook groups phrases by situation', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/phrases' });
  expect(await screen.findByText('Market')).toBeTruthy();
  expect(screen.getByTestId('entry-T3')).toBeTruthy();
  expect(screen.queryByTestId('entry-T1')).toBeNull();
});

test('kids: Words opens picture cards, and a card opens the word; Back returns', async () => {
  await renderRouter(routes([child]), { initialUrl: '/' });
  await fireEvent.press(await screen.findByTestId('kids-words'));
  expect(screen).toHavePathname('/kids/words');
  await fireEvent.press(await screen.findByTestId('kids-word-T1'));
  expect(screen).toHavePathname('/entry/T1');
  await act(() => testRouter.back());
  expect(screen).toHavePathname('/kids/words');
  await act(() => testRouter.back());
  expect(screen).toHavePathname('/kids');
});
