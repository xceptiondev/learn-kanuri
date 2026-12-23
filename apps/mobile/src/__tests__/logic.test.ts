import { ageToBand, bandFromAgeInput, isMinor } from '../profiles/age';
import { homeRouteFor, needsParentGate, routeGuards, safeGateDestination } from '../profiles/guards';
import { checkAnswer, COOLDOWN_MS, createChallenge, initialGateState, MAX_ATTEMPTS } from '../profiles/parentGate';
import { isGateUnlocked, lockGate, onboardingDraft, UNLOCK_MS, unlockGate } from '../profiles/session';
import type { LearnerProfile } from '../profiles/types';
import { modeForBand } from '../profiles/types';
import { dayIndex } from '../content/wordOfDay';
import { routeForExternalLink } from '../security/deepLinks';
import { contrastRatio, TEXT_PAIRS } from '../ui/theme';
import { pickLanguage } from '../i18n';
import en from '../i18n/en.json';
import ha from '../i18n/ha.json';

const profile = (ageBand: LearnerProfile['ageBand'], mode: LearnerProfile['mode']): LearnerProfile => ({
  id: 'p',
  nickname: 'N',
  avatar: 'sun',
  ageBand,
  mode,
  createdAt: 0,
});

describe('age screen (SPEC §3)', () => {
  test.each([
    ['9', 'kids'],
    ['12', 'kids'],
    ['13', 'teen'],
    ['17', 'teen'],
    ['18', 'adult'],
    ['30', 'adult'],
  ])('age %s → %s', (input, band) => {
    expect(bandFromAgeInput(input)).toEqual({ ok: true, band });
  });

  test('rejects empty, non-numeric and out-of-range input', () => {
    expect(bandFromAgeInput('')).toEqual({ ok: false, reason: 'empty' });
    expect(bandFromAgeInput('  ')).toEqual({ ok: false, reason: 'empty' });
    expect(bandFromAgeInput('1e2')).toEqual({ ok: false, reason: 'not_a_number' });
    expect(bandFromAgeInput('-5')).toEqual({ ok: false, reason: 'not_a_number' });
    expect(bandFromAgeInput('2')).toEqual({ ok: false, reason: 'out_of_range' });
    expect(bandFromAgeInput('121')).toEqual({ ok: false, reason: 'out_of_range' });
  });

  test('result contains only the band, never the age', () => {
    const r = bandFromAgeInput('42');
    expect(Object.keys(r).sort()).toEqual(['band', 'ok']);
  });

  test('everyone under 18 is a minor (NDPA)', () => {
    expect(isMinor(ageToBand(12))).toBe(true);
    expect(isMinor(ageToBand(17))).toBe(true);
    expect(isMinor(ageToBand(18))).toBe(false);
  });

  test('modes follow the band; adults choose', () => {
    expect(modeForBand('kids', 'reader')).toBe('kids');
    expect(modeForBand('teen', 'reader')).toBe('teen');
    expect(modeForBand('adult', 'reader')).toBe('reader');
    expect(modeForBand('adult')).toBe('newcomer');
  });
});

describe('parent gate', () => {
  const fixed = createChallenge(() => 4); // 7 × 7
  test('challenge is written in words, not digits', () => {
    expect(fixed.words).toEqual(['seven', 'seven']);
    expect(fixed.answer).toBe(49);
    expect(fixed.words.join(' ')).not.toMatch(/\d/);
  });

  test('operands always 3..12', () => {
    for (let i = 0; i < 10; i++) {
      const c = createChallenge(() => i);
      expect(c.a).toBeGreaterThanOrEqual(3);
      expect(c.a).toBeLessThanOrEqual(12);
    }
  });

  test('correct answer passes', () => {
    expect(checkAnswer(fixed, ' 49 ', initialGateState, 0)).toEqual({ status: 'passed' });
  });

  test(`locks for ${COOLDOWN_MS / 1000}s after ${MAX_ATTEMPTS} wrong answers, then resets`, () => {
    let state = initialGateState;
    let r = checkAnswer(fixed, '1', state, 0);
    expect(r.status).toBe('wrong');
    state = r.status === 'passed' ? state : r.state;
    r = checkAnswer(fixed, '2', state, 1);
    state = r.status === 'passed' ? state : r.state;
    r = checkAnswer(fixed, '3', state, 2);
    expect(r.status).toBe('locked');
    state = r.status === 'passed' ? state : r.state;
    // Even the right answer is refused while locked
    expect(checkAnswer(fixed, '49', state, 1000).status).toBe('locked');
    // After the cooldown it works again
    expect(checkAnswer(fixed, '49', state, 2 + COOLDOWN_MS).status).toBe('passed');
  });

  test('non-numeric answers never pass', () => {
    expect(checkAnswer(fixed, '49abc', initialGateState, 0).status).toBe('wrong');
    expect(checkAnswer(fixed, '4.9e1', initialGateState, 0).status).toBe('wrong');
  });

  test('unlock lasts 2 minutes and can be locked early', () => {
    unlockGate(1000);
    expect(isGateUnlocked(1000 + UNLOCK_MS - 1)).toBe(true);
    expect(isGateUnlocked(1000 + UNLOCK_MS)).toBe(false);
    unlockGate();
    lockGate();
    expect(isGateUnlocked()).toBe(false);
  });
});

describe('shared-phone guards (SPEC §12)', () => {
  test('child and teen profiles need the gate; adults and first run do not', () => {
    expect(needsParentGate(profile('kids', 'kids'), 'switch_profile')).toBe(true);
    expect(needsParentGate(profile('teen', 'teen'), 'open_settings')).toBe(true);
    expect(needsParentGate(profile('adult', 'reader'), 'open_settings')).toBe(false);
    expect(needsParentGate(null, 'add_profile')).toBe(false);
  });

  test('kids land in the kids area, everyone else in the main tabs', () => {
    expect(homeRouteFor(profile('kids', 'kids'))).toBe('/kids');
    expect(homeRouteFor(profile('teen', 'teen'))).toBe('/');
  });

  test('gate redirect only goes to allow-listed internal routes', () => {
    expect(safeGateDestination('/settings')).toBe('/settings');
    expect(safeGateDestination('/profiles')).toBe('/profiles');
    // Adding a learner now starts from the Learners screen, never straight from the gate.
    expect(safeGateDestination('/onboarding/age')).toBeNull();
    expect(safeGateDestination('https://evil.example')).toBeNull();
    expect(safeGateDestination('/onboarding/mode')).toBeNull();
    expect(safeGateDestination(['/settings'])).toBeNull();
    expect(safeGateDestination(undefined)).toBeNull();
  });

  test('only one area is reachable at a time, so Back cannot return to setup', () => {
    expect(routeGuards({ needsOnboarding: true, active: null })).toEqual({ onboarding: true, kids: false, main: false, shared: false });
    expect(routeGuards({ needsOnboarding: false, active: profile('adult', 'reader') })).toEqual({
      onboarding: false,
      kids: false,
      main: true,
      shared: true,
    });
    expect(routeGuards({ needsOnboarding: false, active: profile('kids', 'kids') })).toEqual({
      onboarding: false,
      kids: true,
      main: false,
      shared: true,
    });
    // A grown-up adding a learner keeps their home underneath.
    expect(routeGuards({ needsOnboarding: true, active: profile('adult', 'newcomer') }).main).toBe(true);
  });

  test('onboarding draft is in memory and clearable', () => {
    onboardingDraft.set({ band: 'teen' });
    expect(onboardingDraft.get().band).toBe('teen');
    onboardingDraft.clear();
    expect(onboardingDraft.get()).toEqual({});
  });
});

describe('external links (SPEC §6.7)', () => {
  test('cold-start links open the start screen; nothing else is reachable', () => {
    expect(routeForExternalLink('learnkanuri://onboarding/mode?band=adult', true)).toBe('/');
    expect(routeForExternalLink('/settings', true)).toBe('/');
    expect(routeForExternalLink('/(main)/profile', false)).toBeNull();
    expect(routeForExternalLink('%%%not a url', true)).toBe('/');
  });
});

describe('accessibility: colour contrast (WCAG 2.2 AA)', () => {
  test.each(TEXT_PAIRS)('%s on %s (%s) ≥ 4.5:1', (fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('word of the day', () => {
  test('stable within a day and always in range', () => {
    const d = new Date(2026, 11, 22, 8);
    expect(dayIndex(d, 17)).toBe(dayIndex(new Date(2026, 11, 22, 23), 17));
    for (let i = 0; i < 40; i++) {
      const idx = dayIndex(new Date(2026, 0, 1 + i), 17);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(17);
    }
    expect(dayIndex(d, 0)).toBe(-1);
  });
});

describe('UI language', () => {
  test('saved choice wins, then device, then English', () => {
    expect(pickLanguage('ha', 'en')).toBe('ha');
    expect(pickLanguage(null, 'ha')).toBe('ha');
    expect(pickLanguage(null, 'fr')).toBe('en');
    expect(pickLanguage('xx', null)).toBe('en');
  });

  test('Hausa file has exactly the same keys as English (nothing missing or stray)', () => {
    const keys = (o: object, p = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v as object, `${p}${k}.`) : [`${p}${k}`]));
    expect(keys(ha).sort()).toEqual(keys(en).sort());
  });
});
