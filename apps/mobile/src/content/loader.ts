import { Asset } from 'expo-asset';
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { getSetting, inTransaction, setSetting } from '../db/schema';
import { BUNDLED_PACK_ASSET, BUNDLED_PACK_MANIFEST } from './manifest';
import { type ContentPack, isPlaceholder, type PackManifest, verifyPack } from './pack';
import { buildSearchText } from './search';

export type LoadOutcome =
  | { status: 'up_to_date'; version: number }
  | { status: 'imported'; version: number; entries: number; placeholders: number }
  | { status: 'rejected'; reason: string };

export const sha256Hex = (text: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text, { encoding: Crypto.CryptoEncoding.HEX });

/** Imports a verified pack in one transaction, replacing the previous version. */
export async function importPack(db: SQLiteDatabase, pack: ContentPack): Promise<void> {
  await inTransaction(db, async (tx) => {
    await tx.runAsync('DELETE FROM entries');
    for (const e of pack.entries) {
      await tx.runAsync(
        `INSERT INTO entries (id, kind, kanuri, kanuri_ajami, english, hausa, category, orthography, dialect, source, licence, pack_version,
                              part_of_speech, example_kanuri, example_english, note, audio, search_text)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        e.id,
        e.kind,
        e.kanuri,
        e.kanuriAjami ?? null,
        e.english,
        e.hausa ?? null,
        e.category ?? null,
        e.orthography,
        e.dialect ?? null,
        e.source,
        e.licence,
        pack.version,
        e.partOfSpeech ?? null,
        e.exampleKanuri ?? null,
        e.exampleEnglish ?? null,
        e.note ?? null,
        e.audio ?? null,
        buildSearchText(e, isPlaceholder(e.kanuri)),
      );
    }
    await tx.runAsync('DELETE FROM story_lines');
    await tx.runAsync('DELETE FROM stories');
    for (const st of pack.stories) {
      await tx.runAsync(
        'INSERT INTO stories (id, title_kanuri, title_english, level, source, licence, pack_version) VALUES (?, ?, ?, ?, ?, ?, ?)',
        st.id,
        st.titleKanuri,
        st.titleEnglish,
        st.level,
        st.source,
        st.licence,
        pack.version,
      );
      for (const [i, line] of st.lines.entries()) {
        await tx.runAsync(
          'INSERT INTO story_lines (story_id, n, kanuri, english, hausa, audio) VALUES (?, ?, ?, ?, ?, ?)',
          st.id,
          i + 1,
          line.kanuri,
          line.english,
          line.hausa ?? null,
          line.audio ?? null,
        );
      }
    }
    await tx.runAsync(
      "INSERT INTO app_settings (key, value) VALUES ('pack_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      String(pack.version),
    );
  });
}

/** Verify-then-import for any pack text (bundled now, downloaded from Phase 2). */
export async function loadPackText(db: SQLiteDatabase, text: string, manifest: PackManifest): Promise<LoadOutcome> {
  const result = await verifyPack(text, manifest, sha256Hex);
  if (!result.ok) return { status: 'rejected', reason: result.reason };
  await importPack(db, result.pack);
  return { status: 'imported', version: result.pack.version, entries: result.pack.entries.length, placeholders: result.placeholderCount };
}

export async function ensureBundledContent(db: SQLiteDatabase): Promise<LoadOutcome> {
  const installed = Number((await getSetting(db, 'pack_version')) ?? '0');
  if (installed >= BUNDLED_PACK_MANIFEST.version) return { status: 'up_to_date', version: installed };
  try {
    const asset = Asset.fromModule(BUNDLED_PACK_ASSET);
    await asset.downloadAsync();
    let text: string;
    if (Platform.OS === 'web') {
      // Web previews only: the pack is served as a static file.
      text = await (await fetch(asset.uri)).text();
    } else {
      if (!asset.localUri) return { status: 'rejected', reason: 'asset_unavailable' };
      text = await new File(asset.localUri).text();
    }
    const outcome = await loadPackText(db, text, BUNDLED_PACK_MANIFEST);
    if (outcome.status === 'rejected') await setSetting(db, 'last_pack_error', outcome.reason);
    return outcome;
  } catch {
    // No details logged: errors here never contain user data, but we keep release logs minimal (SPEC §6.6).
    return { status: 'rejected', reason: 'read_failed' };
  }
}
