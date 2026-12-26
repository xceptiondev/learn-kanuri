import { z } from 'zod';

/**
 * Content packs (SPEC §6.7, §13): the same verification path is used for the
 * pack bundled with the app and, from Phase 2, for packs downloaded over the air.
 * A pack is rejected unless its SHA-256 matches the manifest AND it parses.
 */
export const EntrySchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(['word', 'phrase', 'proverb']),
  kanuri: z.string().min(1).max(500),
  kanuriAjami: z.string().max(500).optional(),
  english: z.string().min(1).max(500),
  hausa: z.string().max(500).optional(),
  category: z.string().max(64).optional(),
  orthography: z.string().max(32).default('standard'),
  dialect: z.string().max(64).optional(),
  partOfSpeech: z.string().max(32).optional(),
  exampleKanuri: z.string().max(500).optional(),
  exampleEnglish: z.string().max(500).optional(),
  note: z.string().max(500).optional(),
  /** Bundled recording, named after the entry's ID (e.g. K0001.m4a). */
  audio: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}\.(m4a|mp3|wav)$/)
    .optional(),
  source: z.string().min(1).max(200),
  licence: z.string().min(1).max(64),
});

const text = (max: number) => z.string().min(1).max(max);

/** One line of a story: shown, read aloud and translated one at a time (read-along). */
export const StoryLineSchema = z.object({
  kanuri: text(500),
  english: text(500),
  hausa: z.string().max(500).optional(),
  /** Recording of this line, named <storyId>-<NN>, e.g. S001-01.m4a. */
  audio: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}\.(m4a|mp3|wav)$/)
    .optional(),
});

export const StorySchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  titleKanuri: text(120),
  titleEnglish: text(120),
  /** "kids" stories also appear in the Kids area. */
  level: z.enum(['kids', 'all']),
  source: text(200),
  licence: text(100),
  lines: z.array(StoryLineSchema).min(1).max(200),
});

export const PackSchema = z.object({
  format: z.literal('learn-kanuri-pack'),
  version: z.number().int().positive(),
  entries: z.array(EntrySchema).max(50_000),
  stories: z.array(StorySchema).max(1_000).default([]),
});

export type PackEntry = z.infer<typeof EntrySchema>;
export type ContentPack = z.infer<typeof PackSchema>;
export type PackStory = z.infer<typeof StorySchema>;

export interface PackManifest {
  version: number;
  sha256: string;
}

export type Sha256Hex = (text: string) => Promise<string>;

export type VerifyResult =
  | { ok: true; pack: ContentPack; placeholderCount: number }
  | { ok: false; reason: 'checksum_mismatch' | 'invalid_json' | 'invalid_schema' | 'version_mismatch' };

export const PLACEHOLDER_PREFIX = '[KANURI:';

export function isPlaceholder(kanuri: string): boolean {
  return kanuri.startsWith(PLACEHOLDER_PREFIX);
}

export async function verifyPack(text: string, manifest: PackManifest, sha256Hex: Sha256Hex): Promise<VerifyResult> {
  const actual = (await sha256Hex(text)).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(manifest.sha256) || actual !== manifest.sha256.toLowerCase()) {
    return { ok: false, reason: 'checksum_mismatch' };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
  const parsed = PackSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'invalid_schema' };
  if (parsed.data.version !== manifest.version) return { ok: false, reason: 'version_mismatch' };
  const placeholderCount = parsed.data.entries.filter((e) => isPlaceholder(e.kanuri)).length;
  return { ok: true, pack: parsed.data, placeholderCount };
}
