/**
 * Android Back behaviour (user report: "back button doesn't exit").
 * Runs the real RootNavigator and screens in Expo Router's test renderer and
 * checks that, after onboarding, nothing is left behind the home screen.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter, testRouter } from 'expo-router/testing-library';
import { BackHandler } from 'react-native';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));
jest.mock('expo-sqlite', () => {
  const db = { getFirstAsync: async () => null, getAllAsync: async () => [], runAsync: async () => ({}) };
  return { useSQLiteContext: () => db };
});
jest.mock('../security/random', () => ({ secureRandomInt: () => 4 }));

import MainLayout from '../app/(main)/_layout';
import MainHome from '../app/(main)/index';
import Dictionary from '../app/(main)/dictionary';
import Learn from '../app/(main)/learn';
import Phrases from '../app/(main)/phrases';
import ProfileTab from '../app/(main)/profile';
import KidsLayout from '../app/kids/_layout';
import KidsHome from '../app/kids/index';
import OnboardingLayout from '../app/onboarding/_layout';
import Age from '../app/onboarding/age';
import Welcome from '../app/onboarding/index';
import Mode from '../app/onboarding/mode';
import Name from '../app/onboarding/name';
import ParentGate from '../app/parent-gate';
import Profiles from '../app/profiles';
import { initI18n } from '../i18n';
import { RootNavigator } from '../navigation/RootNavigator';
import { lockGate, onboardingDraft } from '../profiles/session';
import type { LearnerProfile } from '../profiles/types';
import { FakeProfiles } from '../test-utils/fakeProfiles';

const routes = (initial: LearnerProfile[] = []) => ({
  _layout: () => (
    <FakeProfiles initial={initial}>
      <RootNavigator />
    </FakeProfiles>
  ),
  'onboarding/_layout': OnboardingLayout,
  'onboarding/index': Welcome,
  'onboarding/age': Age,
  'onboarding/name': Name,
  'onboarding/mode': Mode,
  '(main)/_layout': MainLayout,
  '(main)/index': MainHome,
  '(main)/learn': Learn,
  '(main)/dictionary': Dictionary,
  '(main)/phrases': Phrases,
  '(main)/profile': ProfileTab,
  'kids/_layout': KidsLayout,
  'kids/index': KidsHome,
  profiles: Profiles,
  'parent-gate': ParentGate,
});

const adult: LearnerProfile = { id: 'a1', nickname: 'Baba', avatar: 'sun', ageBand: 'adult', mode: 'newcomer', createdAt: 0 };

beforeAll(() => {
  initI18n('en');
});
beforeEach(() => {
  lockGate();
  onboardingDraft.clear();
});

async function finishAdultOnboarding() {
  await fireEvent.press(screen.getByTestId('start'));
  await fireEvent.changeText(screen.getByTestId('age-input'), '30');
  await fireEvent.press(screen.getByTestId('age-continue'));
  await fireEvent.changeText(screen.getByTestId('nickname-input'), 'Baba');
  await fireEvent.press(screen.getByTestId('name-continue'));
  await fireEvent.press(screen.getByLabelText('Learn useful phrases'));
}

describe('Android Back', () => {
  test('first run opens on the welcome screen', async () => {
    await renderRouter(routes(), { initialUrl: '/' });
    expect(screen).toHavePathname('/onboarding');
  });

  test('after an adult finishes onboarding, Home is the only screen left', async () => {
    await renderRouter(routes(), { initialUrl: '/' });
    await finishAdultOnboarding();
    expect(screen).toHavePathname('/');
    expect(testRouter.canGoBack()).toBe(false); // Back now exits the app
  });

  test('after a child finishes onboarding, the Kids area is the only screen left', async () => {
    await renderRouter(routes(), { initialUrl: '/' });
    await fireEvent.press(screen.getByTestId('start'));
    await fireEvent.changeText(screen.getByTestId('age-input'), '8');
    await fireEvent.press(screen.getByTestId('age-continue'));
    await fireEvent.press(screen.getByTestId('name-continue'));
    expect(screen).toHavePathname('/kids');
    expect(testRouter.canGoBack()).toBe(false);
  });

  test('Back retraces the sections the user visited, in order, until Home', async () => {
    await renderRouter(routes([adult]), { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: 'Learn' }));
    await act(() => router.navigate('/dictionary'));
    await act(() => router.navigate('/phrases'));
    await act(() => router.navigate('/learn'));
    expect(screen).toHavePathname('/learn');

    // Full history, not a jump to Home: learn → phrases → dictionary → learn → home
    for (const expected of ['/phrases', '/dictionary', '/learn']) {
      await act(() => testRouter.back());
      expect(screen).toHavePathname(expected);
    }
    await act(() => testRouter.back());
    expect(screen).toHavePathname('/');
  });

  test('only Home closes the app on Back', async () => {
    const exit = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
    type Listener = Parameters<typeof BackHandler.addEventListener>[1];
    type BackEvent = Parameters<Listener>[0];
    const listeners: Listener[] = [];
    const add = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, fn) => {
      listeners.push(fn);
      return { remove: () => listeners.splice(listeners.indexOf(fn), 1) };
    });
    const pressBack = () => {
      for (const fn of [...listeners].reverse()) if (fn({} as BackEvent)) return true;
      return false;
    };

    await renderRouter(routes([adult]), { initialUrl: '/' });
    await act(() => router.navigate('/dictionary'));
    exit.mockClear();
    await act(() => pressBack());
    expect(exit).not.toHaveBeenCalled(); // left Dictionary for Home instead of closing

    expect(screen).toHavePathname('/');
    await act(() => pressBack());
    expect(exit).toHaveBeenCalledTimes(1); // Back on Home closes the app

    add.mockRestore();
    exit.mockRestore();
  });

  test('adding a learner: Back returns to Learners; finishing lands on their home with no history', async () => {
    await renderRouter(routes([adult]), { initialUrl: '/profiles' });
    await fireEvent.press(screen.getByTestId('add-profile'));
    expect(screen).toHavePathname('/onboarding/age');
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(screen).toHavePathname('/profiles');

    await fireEvent.press(screen.getByTestId('add-profile'));
    await fireEvent.changeText(screen.getByTestId('age-input'), '7');
    await fireEvent.press(screen.getByTestId('age-continue'));
    await fireEvent.press(screen.getByTestId('name-continue'));
    expect(screen).toHavePathname('/kids');
    expect(testRouter.canGoBack()).toBe(false);
  });

  test('onboarding cannot be reopened by a link once a learner exists', async () => {
    await renderRouter(routes([adult]), { initialUrl: '/onboarding/age' });
    expect(screen).not.toHavePathname('/onboarding/age');
  });
});
