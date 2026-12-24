/**
 * Phase 3 screens, real navigator over a real database: a full lesson (cards →
 * quiz → result), unlocking, home stats, review, and the kids path.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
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
jest.mock('../audio/assets', () => ({ AUDIO_ASSETS: {} }));

import MainLayout from '../app/(main)/_layout';
import Dictionary from '../app/(main)/dictionary';
import MainHome from '../app/(main)/index';
import Learn from '../app/(main)/learn';
import Phrases from '../app/(main)/phrases';
import ProfileTab from '../app/(main)/profile';
import EntryScreen from '../app/entry/[id]';
import KidsLayout from '../app/kids/_layout';
import KidsHome from '../app/kids/index';
import KidsLearn from '../app/kids/learn';
import LessonScreen from '../app/lesson/[id]';
import Review from '../app/review';
import { loadPackText } from '../content/loader';
import { migrate } from '../db/schema';
import { initI18n } from '../i18n';
import { RootNavigator } from '../navigation/RootNavigator';
import type { LearnerProfile } from '../profiles/types';
import { FakeProfiles } from '../test-utils/fakeProfiles';

// Placeholders only, like the app today: lessons must still be playable with sample labels.
const ids = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8'];
const PACK = {
  format: 'learn-kanuri-pack',
  version: 4,
  entries: ids.map((id, i) => ({ id, kind: 'word', category: i < 5 ? 'greetings' : 'family', kanuri: `[KANURI: w${id}]`, english: `meaning ${id}`, source: 's', licence: 'l' })),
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
  '(main)/learn': Learn,
  '(main)/dictionary': Dictionary,
  '(main)/phrases': Phrases,
  '(main)/profile': ProfileTab,
  'entry/[id]': EntryScreen,
  'lesson/[id]': LessonScreen,
  review: Review,
  'kids/_layout': KidsLayout,
  'kids/index': KidsHome,
  'kids/learn': KidsLearn,
});

beforeAll(async () => {
  initI18n('en');
  await migrate(mockDb as never);
  const text = JSON.stringify(PACK);
  await loadPackText(mockDb as never, text, { version: 4, sha256: createHash('sha256').update(text, 'utf8').digest('hex') });
  for (const p of [adult, child]) {
    await mockDb.runAsync('INSERT INTO learner_profiles (id, nickname, avatar, age_band, mode, created_at) VALUES (?, ?, ?, ?, ?, 0)', p.id, p.nickname, p.avatar, p.ageBand, p.mode);
  }
});
beforeEach(async () => {
  for (const t of ['progress', 'lesson_progress', 'activity']) await mockDb.runAsync(`DELETE FROM ${t}`);
});

/** Answers every question; right unless `wrong` lists the entry. */
async function playQuiz(wrong: string[] = []) {
  for (;;) {
    const q = await screen.findByTestId(/^question-/);
    const id = String(q.props.testID).replace('question-', '');
    const pick = wrong.includes(id) ? screen.getAllByTestId(/^option-/).find((o) => o.props.testID !== `option-${id}`)! : screen.getByTestId(`option-${id}`);
    await fireEvent.press(pick);
    await fireEvent.press(screen.getByTestId('check'));
    await fireEvent.press(screen.getByTestId('continue'));
    if (screen.queryByTestId('lesson-result') || screen.queryByTestId('review-result')) return;
  }
}

async function startLesson(id: string) {
  await fireEvent.press(await screen.findByTestId(`lesson-${id}`));
  for (let i = 0; i < 5; i++) {
    const next = await screen.findByTestId('next-card');
    await fireEvent.press(next);
    if (screen.queryByTestId('check')) return;
  }
}

test('Learn shows the path; only the first lesson is open', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/learn' });
  expect(await screen.findByTestId('lesson-greetings-1')).toBeTruthy();
  expect(screen.getByLabelText(/Lesson 1, 3 items, locked/)).toBeTruthy(); // family-1
});

test('a full lesson with sample labels: pass, earn XP and stars, open the next lesson', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/learn' });
  await startLesson('greetings-1');
  expect(screen.getAllByText(/^Sample K/).length).toBeGreaterThan(0);
  await playQuiz(['K2']);
  expect(screen.getByText('Well done!')).toBeTruthy();
  expect(screen.getByText('4 of 5 right')).toBeTruthy();
  expect(screen.getByText('+60 XP')).toBeTruthy(); // 4 × 10 + 20 bonus
  await fireEvent.press(screen.getByTestId('lesson-done'));
  await waitFor(() => expect(screen.getByLabelText(/Lesson 1, 3 items, not started/)).toBeTruthy());
});

test('failing a lesson keeps the next one locked and offers another go', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/learn' });
  await startLesson('greetings-1');
  await playQuiz(['K1', 'K2', 'K3']);
  expect(screen.getByText('Nearly there')).toBeTruthy();
  expect(screen.queryByTestId('lesson-done')).toBeNull();
  expect(screen.getByTestId('lesson-again')).toBeTruthy();
});

test('home shows real progress, and a wrong word comes back for review the same day', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/' });
  await fireEvent.press(await screen.findByTestId('home-continue')); // Home suggests the first lesson
  expect(screen).toHavePathname('/lesson/greetings-1');
  for (let i = 0; i < 5; i++) await fireEvent.press(await screen.findByTestId('next-card'));
  await playQuiz(['K3']);
  await fireEvent.press(screen.getByTestId('lesson-done'));
  expect(screen).toHavePathname('/');
  expect(await screen.findByTestId('home-review')).toBeTruthy();
  expect(screen.getByText('60')).toBeTruthy(); // XP chip: 4×10 + 20
  await fireEvent.press(screen.getByTestId('home-review'));
  expect(screen).toHavePathname('/review');
  await playQuiz();
  expect(screen.getByText('Review done')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('review-done'));
  await waitFor(() => expect(screen.queryByTestId('home-review')).toBeNull());
});

test('a locked lesson opened by link explains why', async () => {
  await renderRouter(routes([adult]), { initialUrl: '/lesson/family-1' });
  expect(await screen.findByText('Not open yet')).toBeTruthy();
});

test('kids: Play opens the path; a lesson uses three big choices', async () => {
  await renderRouter(routes([child]), { initialUrl: '/' });
  await fireEvent.press(await screen.findByTestId('kids-learn'));
  expect(screen).toHavePathname('/kids/learn');
  await startLesson('greetings-1');
  expect(screen.getAllByTestId(/^option-/)).toHaveLength(3);
});
