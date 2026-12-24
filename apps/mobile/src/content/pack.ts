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

export const PackSchema = z.object({
  format: z.literal('learn-kanuri-pack'),
  version: z.number().int().positive(),
  entries: z.array(EntrySchema).max(50_000),
});

export type PackEntry = z.infer<typeof EntrySchema>;
export type ContentPack = z.infer<typeof PackSchema>;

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
