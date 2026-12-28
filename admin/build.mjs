// Builds the staff website into dist/ for GitHub Pages.
// - bundles src/main.js with supabase-js (no third-party script hosts)
// - bundles the latest content pack's word list so staff see the word a
//   recording is for (public content, same as in the app)
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const seedDir = join(here, '..', 'content', 'seed');
const out = join(here, 'dist');

const packs = (await readdir(seedDir)).filter((f) => /^pack-v\d+\.json$/.test(f));
packs.sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
const latest = JSON.parse(await readFile(join(seedDir, packs.at(-1)), 'utf8'));
const entries = Object.fromEntries((latest.entries ?? []).map((e) => [e.id, { english: e.english, kanuri: e.kanuri }]));
await writeFile(join(here, 'src', 'entries.json'), JSON.stringify(entries));

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await build({
  entryPoints: [join(here, 'src', 'main.js')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  outfile: join(out, 'app.js'),
  legalComments: 'none',
});
await copyFile(join(here, 'src', 'index.html'), join(out, 'index.html'));
await copyFile(join(here, 'src', 'styles.css'), join(out, 'styles.css'));
await writeFile(join(out, '.nojekyll'), '');
console.log(`built admin site from ${packs.at(-1)} (${Object.keys(entries).length} words)`);
