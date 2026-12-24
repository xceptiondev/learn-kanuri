import assert from 'node:assert/strict';
import { test } from 'node:test';

import { textProblem, validatePack } from '../lib/pack-rules.mjs';
import { entriesFromSheet, parseCsv } from '../lib/sheet.mjs';

const HEADER =
  'ID,Type,Category,Kanuri,English,Hausa,Example (Kanuri),Example (English),Kanuri (Ajami),Part of speech,Dialect,Note for learners,Audio file,Speaker,Source,Written by,Checked by,Status,Reviewer notes';
const row = (o) =>
  [o.id, o.type ?? 'word', o.cat ?? 'greetings', o.kanuri ?? 'TESTWORD', o.en ?? 'test', o.ha ?? '', '', '', '', '', '', o.note ?? '', '', 'S01', o.src ?? 'own knowledge', o.by ?? 'AB', o.chk ?? 'CD', o.status ?? 'approved', '']
    .map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v))
    .join(',');
const noAudio = { findAudio: () => null };
const rules = { categories: ['greetings', 'food'], audioExists: () => true, audioBytes: () => 1000 };

test('CSV parser handles quotes, commas, newlines and a BOM', () => {
  const rows = parseCsv('\uFEFFa,b\r\n"x, ""y""","line1\nline2"\n');
  assert.deepEqual(rows, [['a', 'b'], ['x, "y"', 'line1\nline2']]);
});

test('only approved rows are imported, and fields are cleaned', () => {
  const csv = [HEADER, row({ id: 'K0001', en: '  hello   there ' }), row({ id: 'K0002', status: 'draft' }), row({ id: 'K0003', status: '' })].join('\n');
  const { entries, problems, skipped } = entriesFromSheet(csv, noAudio);
  assert.deepEqual(problems, []);
  assert.equal(skipped, 2);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].english, 'hello there');
  assert.equal(entries[0].licence, 'contributor-agreement');
  assert.equal('hausa' in entries[0], false);
});

test('rows checked by the writer, placeholders and missing fields are refused', () => {
  const csv = [HEADER, row({ id: 'K0001', by: 'AB', chk: 'ab' }), row({ id: 'K0002', kanuri: '[KANURI: hello]' }), row({ id: 'K0003', src: '' })].join('\n');
  const { problems } = entriesFromSheet(csv, noAudio);
  assert.equal(problems.length, 3);
  assert.match(problems[0], /different person/);
  assert.match(problems[1], /placeholder/);
  assert.match(problems[2], /Source/);
});

test('a missing column is reported instead of guessed', () => {
  const { problems } = entriesFromSheet('ID,Type\nK0001,word', noAudio);
  assert.ok(problems.some((p) => p.includes('"Kanuri"')));
});

test('recordings are attached by ID', () => {
  const csv = [HEADER, row({ id: 'K0001' })].join('\n');
  const { entries } = entriesFromSheet(csv, { findAudio: (id) => `${id}.m4a` });
  assert.equal(entries[0].audio, 'K0001.m4a');
});

test('pack rules: unknown category, bad audio name, markup and direction tricks', () => {
  const base = { id: 'K0001', kind: 'word', kanuri: 'x', english: 'y', source: 's', licence: 'l', category: 'greetings' };
  const pack = (e) => ({ format: 'learn-kanuri-pack', version: 2, entries: [{ ...base, ...e }] });
  assert.deepEqual(validatePack(pack({}), rules).problems, []);
  assert.match(validatePack(pack({ category: 'sports' }), rules).problems[0], /unknown category/);
  assert.match(validatePack(pack({ audio: 'K0002.m4a' }), rules).problems[0], /named after the id/);
  assert.match(validatePack(pack({ audio: 'K0001.m4a' }), { ...rules, audioBytes: () => 5_000_000 }).problems[0], /1.5 MB/);
  assert.match(validatePack(pack({ english: '<b>hi</b>' }), rules).problems[0], /< or >/);
  assert.ok(textProblem('abc\u202Edef'));
  assert.ok(textProblem('e\u0301')); // decomposed: must be NFC
});

// ---- Phase 4: proverbs and stories ----
import { storiesFromSheet } from '../lib/sheet.mjs';

const SHEADER = 'Story ID,Line,Story title (Kanuri),Story title (English),Level,Kanuri,English,Hausa,Audio file,Speaker,Source,Written by,Checked by,Status,Reviewer notes';
const sline = (o) =>
  [o.id ?? 'S001', o.n, o.tk ?? '', o.te ?? '', o.level ?? '', o.kanuri ?? `LINE${o.n}`, o.en ?? `line ${o.n}`, '', '', 'S01', o.src ?? '', 'AB', o.chk ?? 'CD', o.status ?? 'approved', '']
    .map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v))
    .join(',');

test('proverbs need no category; words still do', () => {
  const csv = [HEADER, row({ id: 'K0001', type: 'proverb', cat: '' }), row({ id: 'K0002', cat: '' })].join('\n');
  const { entries, problems } = entriesFromSheet(csv, noAudio);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /K0002.*Category/);
  assert.equal(entries[0].kind, 'proverb');
  assert.equal('category' in entries[0], false);
});

test('stories: lines in order, titles from any row, recordings by story and line', () => {
  const csv = [SHEADER, sline({ n: 2 }), sline({ n: 1, tk: 'TITLE', te: 'The title', level: 'kids', src: 'own knowledge' }), sline({ n: 3 })].join('\n');
  const { stories, problems, waiting } = storiesFromSheet(csv, { findAudio: (name) => (name === 'S001-02' ? 'S001-02.m4a' : null) });
  assert.deepEqual(problems, []);
  assert.deepEqual(waiting, []);
  assert.equal(stories[0].titleEnglish, 'The title');
  assert.deepEqual(stories[0].lines.map((l) => l.english), ['line 1', 'line 2', 'line 3']);
  assert.equal(stories[0].lines[1].audio, 'S001-02.m4a');
  assert.equal(stories[0].lines[0].audio, undefined);
});

test('stories: a story waits until every line is approved; gaps in numbering are refused', () => {
  const csv = [
    SHEADER,
    sline({ n: 1, tk: 'T', te: 'T', level: 'all', src: 's' }),
    sline({ n: 2, status: 'checked' }),
    sline({ id: 'S002', n: 1, tk: 'T', te: 'T', level: 'all', src: 's' }),
    sline({ id: 'S002', n: 3 }),
  ].join('\n');
  const { stories, problems, waiting } = storiesFromSheet(csv, { findAudio: () => null });
  assert.deepEqual(waiting, ['S001']);
  assert.equal(stories.length, 0);
  assert.match(problems[0], /S002.*line numbers/);
});

test('pack rules: story audio named by line; story text checked like words', () => {
  const story = (o = {}) => ({ id: 'S001', titleKanuri: 'T', titleEnglish: 'T', level: 'all', source: 's', licence: 'l', lines: [{ kanuri: 'a', english: 'b', ...o }] });
  const pack = (st) => ({ format: 'learn-kanuri-pack', version: 3, entries: [], stories: [st] });
  assert.deepEqual(validatePack(pack(story({ audio: 'S001-01.m4a' })), rules).problems, []);
  assert.match(validatePack(pack(story({ audio: 'S001-1.m4a' })), rules).problems[0], /S001-01/);
  assert.match(validatePack(pack(story({ english: 'x<y' })), rules).problems[0], /< or >/);
  assert.match(validatePack(pack({ ...story(), level: 'adults' }), rules).problems[0], /level/);
});
