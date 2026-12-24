/**
 * Phase 4: stories with read-along and proverbs, through the real navigator
 * over a real database.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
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
// Line 1 of S1 "ships" with a recording; the others are timed by length.
jest.mock('../audio/assets', () => ({ AUDIO_ASSETS: { 'S1-01.m4a': 201 } }));

import MainLayout from '../app/(main)/_layout';
import MainHome from '../app/(main)/index';
import EntryScreen from '../app/entry/[id]';
import KidsLayout from '../app/kids/_layout';
import KidsHome from '../app/kids/index';
import KidsStories from '../app/kids/stories';
import Proverbs from '../app/proverbs';
import Stories from '../app/stories';
import StoryReader from '../app/story/[id]';
import { loadPackText } from '../content/loader';
import { getStory, listStories, saveReading } from '../content/stories';
import { migrate } from '../db/schema';
import { initI18n } from '../i18n';
import { dayKey } from '../learning/days';
import { getStats } from '../learning/progress';
import { RootNavigator } from '../navigation/RootNavigator';
import type { LearnerProfile } from '../profiles/types';
import { FakeProfiles } from '../test-utils/fakeProfiles';

// Test strings only — not Kanuri.
const PACK = {
  format: 'learn-kanuri-pack',
  version: 5,
  entries: [{ id: 'P1', kind: 'proverb', kanuri: 'Provtest', english: 'literal words', note: 'what it teaches', source: 's', licence: 'l' }],
  stories: [
    { id: 'S1', titleKanuri: 'Titletest', titleEnglish: 'Story one', level: 'kids', source: 's', licence: 'l', lines: [
      { kanuri: 'Lineone', english: 'first line', audio: 'S1-01.m4a' },
      { kanuri: 'Linetwo', english: 'second line', hausa: 'layi na biyu' },
      { kanuri: 'Linethree', english: 'third line' },
    ] },
    { id: 'S2', titleKanuri: '[KANURI: grown-up story]', titleEnglish: 'Story two', level: 'all', source: 's', licence: 'l', lines: [{ kanuri: '[KANURI: x]', english: 'only line' }] },
  ],
};
const adult: LearnerProfile = { id: 'a1', nickname: 'Baba', avatar: 'sun', ageBand: 'adult', mode: 'reader', createdAt: 0 };
const child: LearnerProfile = { id: 'c1', nickname: 'Ami', avatar: 'star', ageBand: 'kids', mode: 'kids', createdAt: 0 };

const routes = (profiles: LearnerProfile[]) => ({
  _layout: () => (
    <FakeProfiles initial={profiles}>
      <RootNavigator />
    </FakeProfiles>
  ),
  '(main)/_layout': MainLayout,
  '(main)/index': MainHome,
  'entry/[id]': EntryScreen,
  stories: Stories,
  'story/[id]': StoryReader,
  proverbs: Proverbs,
  'kids/_layout': KidsLayout,
  'kids/index': KidsHome,
  'kids/stories': KidsStories,
});

beforeAll(async () => {
  initI18n('en');
  await migrate(mockDb as never);
  const text = JSON.stringify(PACK);
  await loadPackText(mockDb as never, text, { version: 5, sha256: createHash('sha256').update(text, 'utf8').digest('hex') });
  for (const p of [adult, child]) {
    await mockDb.runAsync('INSERT INTO learner_profiles (id, nickname, avatar, age_band, mode, created_at) VALUES (?, ?, ?, ?, ?, 0)', p.id, p.nickname, p.avatar, p.ageBand, p.mode);
  }
});
beforeEach(async () => {
  for (const t of ['story_reads', 'activity']) await mockDb.runAsync(`DELETE FROM ${t}`);
  jest.clearAllMocks();
});

describe('stories data', () => {
  test('lines come back in order; kids see kids stories only', async () => {
    const s = await getStory(mockDb as never, 'S1');
    expect(s?.lines.map((l) => l.n)).toEqual([1, 2, 3]);
    expect((await listStories(mockDb as never, adult.id, false)).map((x) => x.id)).toEqual(['S1', 'S2']);
    expect((await listStories(mockDb as never, child.id, true)).map((x) => x.id)).toEqual(['S1']);
  });
  test('reading progress is kept, finishing counts once, and earns the badge', async () => {
    await saveReading(mockDb as never, adult.id, 'S1', 2, 3);
    expect((await listStories(mockDb as never, adult.id, false))[0]).toMatchObject({ last_line: 2, finished: false });
    await saveReading(mockDb as never, adult.id, 'S1', 3, 3);
    await saveReading(mockDb as never, adult.id, 'S1', 1, 3); // reading again keeps "finished"
    expect((await listStories(mockDb as never, adult.id, false))[0]).toMatchObject({ last_line: 1, finished: true });
    expect((await getStats(mockDb as never, adult.id, dayKey())).badges).toContain('firstStory');
  });
});

describe('read-along', () => {
  test('Read along plays recorded lines and times the others, to the end, then rewards once', async () => {
    jest.setTimeout(20000);
    const audio = jest.requireMock('expo-audio') as { __player: { replace: jest.Mock; play: jest.Mock; __finish: () => void } };
    await renderRouter(routes([adult]), { initialUrl: '/story/S1' });
    expect(await screen.findByText('Lineone')).toBeTruthy();
    expect(screen.getByText('layi na biyu')).toBeTruthy(); // Hausa shown with the translation

    await fireEvent.press(screen.getByTestId('read-all'));
    await waitFor(() => expect(audio.__player.replace).toHaveBeenCalledWith(201));
    expect(audio.__player.play).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('line-1').props.accessibilityState).toMatchObject({ selected: true }));

    await act(async () => audio.__player.__finish()); // recording of line 1 ends → line 2 (timed) → line 3 (timed)
    // Lines without recordings are timed by length (at least 2.5 s each).
    await waitFor(() => expect(screen.getByTestId('line-3').props.accessibilityState).toMatchObject({ selected: true }), { timeout: 8000 });
    expect(await screen.findByTestId('story-end', {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByText('+30 XP')).toBeTruthy();
    await waitFor(async () => expect((await getStats(mockDb as never, adult.id, dayKey())).xp).toBe(30));
  });

  test('tapping a line follows just that line; translation can be hidden', async () => {
    await renderRouter(routes([adult]), { initialUrl: '/story/S1' });
    await fireEvent.press(await screen.findByTestId('line-2'));
    await waitFor(() => expect(screen.getByTestId('line-2').props.accessibilityState).toMatchObject({ selected: true }));
    expect(screen.getByTestId('read-all')).toBeTruthy(); // not playing on

    await fireEvent.press(screen.getByTestId('toggle-translation'));
    expect(screen.queryByText('second line')).toBeNull();
    expect(screen.getByText('Linetwo')).toBeTruthy();
  });

  test('sample stories never show invented Kanuri', async () => {
    await renderRouter(routes([adult]), { initialUrl: '/story/S2' });
    expect(await screen.findByText('Sample line 1')).toBeTruthy();
    expect(screen.queryByText('[KANURI: x]')).toBeNull();
  });
});

test('Home → Stories lists both; Home → Proverbs shows the meaning', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/' });
  await fireEvent.press(await screen.findByTestId('tile-stories'));
  expect(await screen.findByTestId('story-S1')).toBeTruthy();
  expect(screen.getByTestId('story-S2')).toBeTruthy();
  await renderRouter(routes([adult]), { initialUrl: '/proverbs' });
  expect(await screen.findByText('what it teaches')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('proverb-P1'));
  expect(await screen.findByText('Meaning')).toBeTruthy();
});

test('kids: the Stories tile opens kids stories only', async () => {
  await renderRouter(routes([child]), { initialUrl: '/' });
  await fireEvent.press(await screen.findByTestId('kids-stories'));
  expect(await screen.findByTestId('story-S1')).toBeTruthy();
  expect(screen.queryByTestId('story-S2')).toBeNull();
});
