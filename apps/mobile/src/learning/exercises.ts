import { isPlaceholder } from '../content/pack';
import type { Entry } from '../content/entries';
import { foldForSearch } from '../content/search';

/** A random number in [0, 1). Injected so tests are repeatable. */
export type Rng = () => number;

export type Exercise =
  /** See (and hear) the Kanuri, pick its meaning. */
  | { type: 'meaning'; entry: Entry; options: Entry[] }
  /** See the meaning, pick the Kanuri. */
  | { type: 'kanuri'; entry: Entry; options: Entry[] }
  /** Only hear it, pick its meaning. Needs a recording. */
  | { type: 'listen'; entry: Entry; options: Entry[] }
  /** Type the Kanuri; special letters optional. Needs real Kanuri. */
  | { type: 'type'; entry: Entry }
  /** Put the words of a phrase in order. Needs real Kanuri of 3+ words. */
  | { type: 'order'; entry: Entry; tiles: string[] }
  /** Pick the missing word in the example sentence. */
  | { type: 'blank'; entry: Entry; before: string; after: string; options: Entry[] };

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  return items
    .map((value) => ({ key: rng(), value }))
    .sort((x, y) => x.key - y.key)
    .map((x) => x.value);
}

/** Small, fast, repeatable random numbers for shuffling (not for security). */
export function seededRng(seed: number): Rng {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const real = (e: Entry) => !isPlaceholder(e.kanuri);
const words = (s: string) => s.split(/\s+/).filter(Boolean);

/**
 * Wrong answers: same kind and category first, then anything else, never an
 * entry with the same meaning (two right answers would be unfair).
 */
function distractors(entry: Entry, pool: readonly Entry[], n: number, rng: Rng): Entry[] {
  const meaning = entry.english.trim().toLowerCase();
  const others = pool.filter((e) => e.id !== entry.id && e.english.trim().toLowerCase() !== meaning);
  const near = shuffle(
    others.filter((e) => e.kind === entry.kind && e.category === entry.category),
    rng,
  );
  const far = shuffle(
    others.filter((e) => !(e.kind === entry.kind && e.category === entry.category)),
    rng,
  );
  return [...near, ...far].slice(0, n);
}

/** Entries that could stand next to this one as wrong answers without giving it away. */
function enoughReal(entry: Entry, pool: readonly Entry[], n: number): boolean {
  return pool.filter((e) => real(e) && e.id !== entry.id && e.english.trim().toLowerCase() !== entry.english.trim().toLowerCase()).length >= n - 1;
}

function choice<T extends 'meaning' | 'kanuri' | 'listen'>(type: T, entry: Entry, pool: readonly Entry[], n: number, rng: Rng) {
  // When the Kanuri is shown as an option, real Kanuri sits only beside real Kanuri, so a sample label can't give it away.
  const from = type === 'kanuri' && real(entry) && enoughReal(entry, pool, n) ? pool.filter(real) : pool;
  return { type, entry, options: shuffle([entry, ...distractors(entry, from, n - 1, rng)], rng) };
}

/** Where the entry's Kanuri sits in its example sentence, if it does. */
function blankIn(entry: Entry): { before: string; after: string } | null {
  const sentence = entry.example_kanuri;
  if (!sentence || !real(entry) || entry.kind !== 'word') return null;
  const at = sentence.toLowerCase().indexOf(entry.kanuri.toLowerCase());
  if (at < 0) return null;
  return { before: sentence.slice(0, at), after: sentence.slice(at + entry.kanuri.length) };
}

export interface ExerciseOptions {
  kids: boolean;
  hasAudio: (e: Entry) => boolean;
  rng: Rng;
}

/**
 * One exercise per item, varying the type. Types that need something the
 * entry doesn't have yet (a recording, real Kanuri, an example) are skipped
 * for it. Children get picture-book choices only, with three options.
 */
export function makeExercises(items: readonly Entry[], pool: readonly Entry[], { kids, hasAudio, rng }: ExerciseOptions): Exercise[] {
  const n = kids ? 3 : 4;
  return items.map((entry, i) => {
    const possible: Exercise['type'][] = ['meaning', 'kanuri'];
    if (hasAudio(entry)) possible.push('listen');
    if (!kids && real(entry)) {
      if (entry.kind === 'word') possible.push('type');
      if (entry.kind !== 'word' && words(entry.kanuri).length >= 3) possible.push('order');
      if (blankIn(entry) && enoughReal(entry, pool, n)) possible.push('blank');
    }
    // Rotate through what's possible so a lesson mixes types.
    const type = possible[(i + Math.floor(rng() * possible.length)) % possible.length]!;
    switch (type) {
      case 'listen':
      case 'meaning':
      case 'kanuri':
        return choice(type, entry, pool, n, rng);
      case 'type':
        return { type, entry };
      case 'order': {
        const tiles = words(entry.kanuri);
        let shuffled = shuffle(tiles, rng);
        for (let tries = 0; tries < 5 && shuffled.join(' ') === tiles.join(' '); tries++) shuffled = shuffle(tiles, rng);
        return { type, entry, tiles: shuffled };
      }
      case 'blank': {
        const b = blankIn(entry)!;
        const opts = shuffle([entry, ...distractors(entry, pool.filter(real), n - 1, rng)], rng);
        return { type, entry, before: b.before, after: b.after, options: opts };
      }
    }
  });
}

/** Typed answers forgive case, accents, special letters and extra spaces. */
export function typedMatches(answer: string, entry: Entry): boolean {
  const a = foldForSearch(answer);
  return a.length > 0 && a === foldForSearch(entry.kanuri);
}

export function orderMatches(tiles: readonly string[], entry: Entry): boolean {
  return tiles.join(' ') === words(entry.kanuri).join(' ');
}
