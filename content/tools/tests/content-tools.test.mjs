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
