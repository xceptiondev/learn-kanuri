// Turns the CSV downloaded from the "Words and phrases" tab of the content
// template into pack entries. Only rows with Status = approved are taken.

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

const COLUMNS = {
  id: 'ID',
  kind: 'Type',
  category: 'Category',
  kanuri: 'Kanuri',
  english: 'English',
  hausa: 'Hausa',
  exampleKanuri: 'Example (Kanuri)',
  exampleEnglish: 'Example (English)',
  kanuriAjami: 'Kanuri (Ajami)',
  partOfSpeech: 'Part of speech',
  dialect: 'Dialect',
  note: 'Note for learners',
  source: 'Source',
  writtenBy: 'Written by',
  checkedBy: 'Checked by',
  status: 'Status',
};
const REQUIRED = ['id', 'kind', 'category', 'kanuri', 'english', 'source', 'writtenBy', 'checkedBy', 'status'];
const OPTIONAL_TEXT = ['hausa', 'exampleKanuri', 'exampleEnglish', 'kanuriAjami', 'partOfSpeech', 'dialect', 'note'];

const clean = (v) => (v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

/**
 * @param {string} csvText
 * @param {{ findAudio: (id: string) => string | null }} opts
 * @returns {{ entries: object[], problems: string[], skipped: number }}
 */
export function entriesFromSheet(csvText, { findAudio }) {
  const rows = parseCsv(csvText);
  const problems = [];
  if (rows.length === 0) return { entries: [], problems: ['the file is empty'], skipped: 0 };
  const header = rows[0].map((h) => clean(h).toLowerCase());
  const col = {};
  for (const [key, name] of Object.entries(COLUMNS)) {
    const at = header.indexOf(name.toLowerCase());
    if (at < 0 && (REQUIRED.includes(key) || key === 'hausa')) problems.push(`column "${name}" is missing`);
    col[key] = at;
  }
  if (problems.length) return { entries: [], problems, skipped: 0 };

  const entries = [];
  let skipped = 0;
  for (let r = 1; r < rows.length; r++) {
    const get = (key) => (col[key] >= 0 ? clean(rows[r][col[key]]) : '');
    const line = `row ${r + 1} (${get('id') || 'no ID'})`;
    if (get('status').toLowerCase() !== 'approved') {
      skipped++;
      continue;
    }
    for (const key of REQUIRED) if (!get(key)) problems.push(`${line}: "${COLUMNS[key]}" is empty`);
    if (get('kanuri').startsWith('[KANURI')) problems.push(`${line}: Kanuri is still a placeholder`);
    if (get('writtenBy') && get('writtenBy').toLowerCase() === get('checkedBy').toLowerCase()) {
      problems.push(`${line}: must be checked by a different person than the writer`);
    }
    const entry = {
      id: get('id'),
      kind: get('kind').toLowerCase(),
      category: get('category').toLowerCase(),
      kanuri: get('kanuri'),
      english: get('english'),
      orthography: 'standard',
      source: get('source'),
      licence: 'contributor-agreement',
    };
    for (const key of OPTIONAL_TEXT) if (get(key)) entry[key] = get(key);
    const audio = findAudio(entry.id);
    if (audio) entry.audio = audio;
    entries.push(entry);
  }
  return { entries, problems, skipped };
}
