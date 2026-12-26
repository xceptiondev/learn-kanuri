#!/usr/bin/env node
// Builds the next content pack from the template's CSV export.
// Usage: node content/tools/import-sheet.mjs <words-and-phrases.csv> [stories.csv]
//   1. In the content template, download the "Words and phrases" tab (and the
//      "Stories" tab, if there are stories) as CSV.
//   2. Put recordings in content/audio/ named <ID>.m4a (or .mp3/.wav).
//   3. Run this, then: node content/tools/build-pack.mjs content/seed/pack-v<N>.json
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { validatePack } from './lib/pack-rules.mjs';
import { entriesFromSheet, storiesFromSheet } from './lib/sheet.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const csvPath = process.argv[2];
const storiesPath = process.argv[3];
if (!csvPath) {
  console.error('Usage: node content/tools/import-sheet.mjs <words-and-phrases.csv> [stories.csv]');
  process.exit(2);
}
const audioDir = resolve(root, 'content/audio');
const seedDir = resolve(root, 'content/seed');
const findAudio = (id) => ['m4a', 'mp3', 'wav'].map((ext) => `${id}.${ext}`).find((f) => existsSync(resolve(audioDir, f))) ?? null;

const { entries, problems, skipped } = entriesFromSheet(readFileSync(resolve(csvPath), 'utf8'), { findAudio });
const storyResult = storiesPath
  ? storiesFromSheet(readFileSync(resolve(storiesPath), 'utf8'), { findAudio })
  : { stories: [], problems: [], waiting: [] };
problems.push(...storyResult.problems);
const versions = readdirSync(seedDir)
  .map((f) => /^pack-v(\d+)\.json$/.exec(f)?.[1])
  .filter(Boolean)
  .map(Number);
const version = Math.max(0, ...versions) + 1;
const pack = { format: 'learn-kanuri-pack', version, entries, stories: storyResult.stories };
const categories = JSON.parse(readFileSync(resolve(root, 'apps/mobile/src/content/categories.json'), 'utf8'));
const checked = validatePack(pack, {
  categories,
  audioExists: (f) => existsSync(resolve(audioDir, f)),
  audioBytes: (f) => statSync(resolve(audioDir, f)).size,
});
const all = [...problems, ...checked.problems];
if (all.length) {
  console.error(`Not imported. Fix these in the sheet and download it again:\n - ${all.join('\n - ')}`);
  process.exit(1);
}
if (entries.length === 0) {
  console.error('No approved rows found. Only rows with Status = approved are imported.');
  process.exit(1);
}
const out = resolve(seedDir, `pack-v${version}.json`);
writeFileSync(out, JSON.stringify(pack, null, 2) + '\n');
const withAudio = entries.filter((e) => e.audio).length;
console.log(`Wrote ${out}: ${entries.length} approved entries (${withAudio} with recordings); ${skipped} rows not yet approved were left out.`);
if (storiesPath) {
  console.log(`Stories: ${storyResult.stories.length} approved; waiting for approval: ${storyResult.waiting.join(', ') || 'none'}.`);
}
console.log(`Next: node content/tools/build-pack.mjs content/seed/pack-v${version}.json`);
