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

// Public pages (privacy policy, terms, account deletion): the owner's details
// come from legal.json; anything not filled in yet is shown as a highlighted note.
const legal = JSON.parse(await readFile(join(here, 'legal.json'), 'utf8'));
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const missing = [];
const fill = (html) =>
  html.replace(/\{\{(controller|contactEmail|effectiveDate|country)\}\}/g, (_, k) => {
    const v = typeof legal[k] === 'string' ? legal[k].trim() : '';
    if (!v) {
      missing.push(k);
      return `<mark class="todo">[to be filled: ${k}]</mark>`;
    }
    if (k === 'contactEmail') {
      if (!/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(v)) throw new Error('legal.json contactEmail is not an email address');
      return `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
    }
    return esc(v);
  });
for (const page of await readdir(join(here, 'src', 'legal'))) {
  if (!page.endsWith('.html')) continue;
  await writeFile(join(out, page), fill(await readFile(join(here, 'src', 'legal', page), 'utf8')));
}
if (missing.length) console.warn(`legal pages: not filled in yet: ${[...new Set(missing)].join(', ')}`);
await copyFile(join(here, 'src', 'styles.css'), join(out, 'styles.css'));
await writeFile(join(out, '.nojekyll'), '');
console.log(`built admin site from ${packs.at(-1)} (${Object.keys(entries).length} words)`);
