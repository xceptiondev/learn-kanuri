/**
 * Age handling (SPEC §3).
 * The exact age is used only inside this function to pick a band and is never stored.
 */
export type AgeBand = 'kids' | 'teen' | 'adult';

export const MIN_AGE = 3;
export const MAX_AGE = 120;

export type AgeParseResult =
  | { ok: true; band: AgeBand }
  | { ok: false; reason: 'empty' | 'not_a_number' | 'out_of_range' };

/** Parse the raw text from the neutral age field and return a band only. */
export function bandFromAgeInput(raw: string): AgeParseResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: false, reason: 'empty' };
  if (!/^\d{1,3}$/.test(trimmed)) return { ok: false, reason: 'not_a_number' };
  const age = Number(trimmed);
  if (age < MIN_AGE || age > MAX_AGE) return { ok: false, reason: 'out_of_range' };
  return { ok: true, band: ageToBand(age) };
}

export function ageToBand(age: number): AgeBand {
  if (!Number.isInteger(age) || age < 0) throw new RangeError('age must be a non-negative integer');
  if (age < 13) return 'kids';
  if (age < 18) return 'teen';
  return 'adult';
}

/** Under-18 profiles never get accounts, uploads, analytics or ads personalization (NDPA s.31). */
export function isMinor(band: AgeBand): boolean {
  return band !== 'adult';
}
