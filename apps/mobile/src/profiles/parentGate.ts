/**
 * Parent gate (SPEC §3): an adult challenge, never a birthday question.
 * The sum is written in words so that young children who can read digits
 * but not number words can't pass it. Wrong answers trigger a cooldown.
 */
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

export interface GateChallenge {
  a: number;
  b: number;
  /** Words to show, e.g. ["seven", "eight"] → "seven times eight". */
  words: [string, string];
  answer: number;
}

/** randomInt(maxExclusive) is injected so tests are deterministic; the app passes a crypto-backed source. */
export function createChallenge(randomInt: (maxExclusive: number) => number): GateChallenge {
  const a = 3 + randomInt(10); // 3..12
  const b = 3 + randomInt(10);
  return { a, b, words: [WORDS.at(a) ?? '', WORDS.at(b) ?? ''], answer: a * b };
}

export const MAX_ATTEMPTS = 3;
export const COOLDOWN_MS = 30_000;

export interface GateState {
  failures: number;
  lockedUntil: number | null;
}

export const initialGateState: GateState = { failures: 0, lockedUntil: null };

export type GateResult = { status: 'passed' } | { status: 'wrong'; state: GateState } | { status: 'locked'; state: GateState; retryInMs: number };

export function checkAnswer(challenge: GateChallenge, rawAnswer: string, state: GateState, now: number): GateResult {
  if (state.lockedUntil !== null && now < state.lockedUntil) {
    return { status: 'locked', state, retryInMs: state.lockedUntil - now };
  }
  const base: GateState = state.lockedUntil !== null && now >= state.lockedUntil ? initialGateState : state;
  const trimmed = rawAnswer.trim();
  if (/^\d{1,4}$/.test(trimmed) && Number(trimmed) === challenge.answer) {
    return { status: 'passed' };
  }
  const failures = base.failures + 1;
  if (failures >= MAX_ATTEMPTS) {
    const locked: GateState = { failures, lockedUntil: now + COOLDOWN_MS };
    return { status: 'locked', state: locked, retryInMs: COOLDOWN_MS };
  }
  return { status: 'wrong', state: { failures, lockedUntil: null } };
}
