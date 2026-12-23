import { fireEvent, render, screen } from '@testing-library/react-native';

let mockParams: Record<string, unknown> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canDismiss: () => false, dismissAll: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: unknown }) => {
    const { Text } = require('react-native');
    return <Text testID="redirect">{JSON.stringify(href)}</Text>;
  },
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
// Deterministic gate question: 3 + 4 = 7 → "seven times seven" = 49
jest.mock('../security/random', () => ({ secureRandomInt: () => 4 }));

import { initI18n } from '../i18n';
import AgeScreen from '../app/onboarding/age';
import ParentGate from '../app/parent-gate';
import { isGateUnlocked, lockGate, onboardingDraft } from '../profiles/session';
import { FakeProfiles } from '../test-utils/fakeProfiles';

const mockRouter = jest.requireMock('expo-router').router as { push: jest.Mock; replace: jest.Mock; back: jest.Mock };

beforeAll(() => {
  initI18n('en');
});
beforeEach(() => {
  jest.clearAllMocks();
  lockGate();
  onboardingDraft.clear();
  mockParams = {};
});

describe('age screen', () => {
  test('starts empty, with no default age', async () => {
    await render(
      <FakeProfiles>
        <AgeScreen />
      </FakeProfiles>,
    );
    expect(screen.getByTestId('age-input').props.value).toBe('');
  });

  test('asks again when empty, without navigating', async () => {
    await render(
      <FakeProfiles>
        <AgeScreen />
      </FakeProfiles>,
    );
    await fireEvent.press(screen.getByTestId('age-continue'));
    expect(screen.getByText('Please type an age.')).toBeTruthy();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  test('strips non-digits as the user types', async () => {
    await render(
      <FakeProfiles>
        <AgeScreen />
      </FakeProfiles>,
    );
    await fireEvent.changeText(screen.getByTestId('age-input'), '1a5b');
    expect(screen.getByTestId('age-input').props.value).toBe('15');
  });

  test('keeps only the band and clears the typed age', async () => {
    await render(
      <FakeProfiles>
        <AgeScreen />
      </FakeProfiles>,
    );
    await fireEvent.changeText(screen.getByTestId('age-input'), '9');
    await fireEvent.press(screen.getByTestId('age-continue'));
    expect(onboardingDraft.get()).toEqual({ band: 'kids' });
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/name');
    expect(screen.getByTestId('age-input').props.value).toBe('');
  });

  test('wording is neutral: no mention of age limits or what unlocks', async () => {
    await render(
      <FakeProfiles>
        <AgeScreen />
      </FakeProfiles>,
    );
    // Only what a person can read or hear: visible text, labels, placeholders (not icon path data).
    type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
    const shown: string[] = [];
    const walk = (n: Node | string | null) => {
      if (n === null) return;
      if (typeof n === 'string') return void shown.push(n);
      if (n.type.startsWith('RNSVG')) return;
      for (const key of ['accessibilityLabel', 'placeholder']) {
        const v = n.props[key]; // eslint-disable-line security/detect-object-injection -- fixed key list
        if (typeof v === 'string') shown.push(v);
      }
      n.children?.forEach(walk);
    };
    walk(screen.toJSON() as unknown as Node);
    expect(shown.length).toBeGreaterThan(3);
    const text = shown.join(' | ');
    expect(text).not.toMatch(/\b(13|18)\b|unlock|adult/i);
  });
});

describe('parent gate', () => {
  test('correct answer unlocks and goes to an allow-listed destination', async () => {
    mockParams = { next: '/profiles' };
    await render(<ParentGate />);
    expect(screen.getByTestId('gate-question').props.children).toBe('What is seven times seven?');
    await fireEvent.changeText(screen.getByTestId('gate-answer'), '49');
    await fireEvent.press(screen.getByTestId('gate-check'));
    expect(isGateUnlocked()).toBe(true);
    expect(mockRouter.replace).toHaveBeenCalledWith('/profiles');
  });

  test('a malicious next parameter is ignored', async () => {
    mockParams = { next: 'https://evil.example/phish' };
    await render(<ParentGate />);
    await fireEvent.changeText(screen.getByTestId('gate-answer'), '49');
    await fireEvent.press(screen.getByTestId('gate-check'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/settings');
  });

  test('three wrong answers lock the gate', async () => {
    await render(<ParentGate />);
    for (const guess of ['1', '2', '3']) {
      await fireEvent.changeText(screen.getByTestId('gate-answer'), guess);
      await fireEvent.press(screen.getByTestId('gate-check'));
    }
    expect(screen.getByText(/Too many tries/)).toBeTruthy();
    expect(screen.getByTestId('gate-answer').props.editable).toBe(false);
    expect(isGateUnlocked()).toBe(false);
  });
});
