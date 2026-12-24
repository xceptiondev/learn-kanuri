// Rules every content pack must pass before it can ship (bundled now, downloaded later).
export const KINDS = ['word', 'phrase', 'proverb'];
export const MAX_AUDIO_BYTES = 1_500_000;
const TEXT_FIELDS = ['kanuri', 'kanuriAjami', 'english', 'hausa', 'exampleKanuri', 'exampleEnglish', 'note', 'dialect', 'partOfSpeech', 'source'];

/** Text that could break or spoof the app's display: control characters, markup. */
export function textProblem(value) {
  if (typeof value !== 'string') return null;
  if (value !== value.normalize('NFC')) return 'not NFC-normalised';
  if (/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value)) return 'contains control or direction-override characters';
  if (/[<>]/.test(value)) return 'contains < or >';
  if (value.length > 500) return 'longer than 500 characters';
  return null;
}

export function validatePack(pack, { categories, audioExists, audioBytes }) {
  const problems = [];
  if (pack?.format !== 'learn-kanuri-pack') problems.push('format must be "learn-kanuri-pack"');
  if (!Number.isInteger(pack?.version) || pack.version < 1) problems.push('version must be a positive integer');
  if (!Array.isArray(pack?.entries)) {
    problems.push('entries must be an array');
    return { problems, placeholders: 0, audioFiles: [] };
  }
  const ids = new Set();
  const audioFiles = [];
  let placeholders = 0;
  for (const [i, e] of pack.entries.entries()) {
    const where = `entry ${i} (${e?.id ?? 'no id'})`;
    const required = ['id', 'kind', 'kanuri', 'english', 'source', 'licence', ...(e.kind === 'proverb' ? [] : ['category'])];
    for (const field of required) {
      if (typeof e[field] !== 'string' || e[field].trim().length === 0) problems.push(`${where}: missing ${field}`);
    }
    if (typeof e.id === 'string' && !/^[A-Za-z0-9_-]{1,64}$/.test(e.id)) problems.push(`${where}: id may only use letters, digits, - and _`);
    if (ids.has(e.id)) problems.push(`${where}: duplicate id`);
    ids.add(e.id);
    if (!KINDS.includes(e.kind)) problems.push(`${where}: kind must be one of ${KINDS.join(', ')}`);
    if (typeof e.category === 'string' && !categories.includes(e.category)) problems.push(`${where}: unknown category "${e.category}"`);
    for (const field of TEXT_FIELDS) {
      const p = textProblem(e[field]);
      if (p) problems.push(`${where}: ${field} ${p}`);
    }
    if (typeof e.kanuri === 'string' && e.kanuri.startsWith('[KANURI:')) placeholders++;
    if (e.audio !== undefined) {
      const m = /^([A-Za-z0-9_-]{1,64})\.(m4a|mp3|wav)$/.exec(e.audio);
      if (!m || m[1] !== e.id) problems.push(`${where}: audio must be named after the id, e.g. ${e.id}.m4a`);
      else if (!audioExists(e.audio)) problems.push(`${where}: recording ${e.audio} not found in content/audio`);
      else if (audioBytes(e.audio) > MAX_AUDIO_BYTES) problems.push(`${where}: recording ${e.audio} is larger than 1.5 MB`);
      else audioFiles.push(e.audio);
    }
  }
  const storyIds = new Set();
  for (const [i, st] of (pack.stories ?? []).entries()) {
    const where = `story ${i} (${st?.id ?? 'no id'})`;
    if (typeof st.id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(st.id)) problems.push(`${where}: id may only use letters, digits, - and _`);
    if (storyIds.has(st.id)) problems.push(`${where}: duplicate story id`);
    storyIds.add(st.id);
    for (const field of ['titleKanuri', 'titleEnglish', 'source', 'licence']) {
      if (typeof st[field] !== 'string' || !st[field].trim()) problems.push(`${where}: missing ${field}`);
      const p = textProblem(st[field]);
      if (p) problems.push(`${where}: ${field} ${p}`);
    }
    if (!['kids', 'all'].includes(st.level)) problems.push(`${where}: level must be kids or all`);
    if (!Array.isArray(st.lines) || st.lines.length === 0) {
      problems.push(`${where}: has no lines`);
      continue;
    }
    for (const [n, line] of st.lines.entries()) {
      const at = `${where} line ${n + 1}`;
      for (const field of ['kanuri', 'english']) if (typeof line[field] !== 'string' || !line[field].trim()) problems.push(`${at}: missing ${field}`);
      for (const field of ['kanuri', 'english', 'hausa']) {
        const p = textProblem(line[field]);
        if (p) problems.push(`${at}: ${field} ${p}`);
      }
      if (typeof line.kanuri === 'string' && line.kanuri.startsWith('[KANURI:')) placeholders++;
      if (line.audio !== undefined) {
        const expected = `${st.id}-${String(n + 1).padStart(2, '0')}`;
        const m = /^([A-Za-z0-9_-]{1,64})\.(m4a|mp3|wav)$/.exec(line.audio);
        if (!m || m[1] !== expected) problems.push(`${at}: audio must be named ${expected}.m4a`);
        else if (!audioExists(line.audio)) problems.push(`${at}: recording ${line.audio} not found in content/audio`);
        else if (audioBytes(line.audio) > MAX_AUDIO_BYTES) problems.push(`${at}: recording ${line.audio} is larger than 1.5 MB`);
        else audioFiles.push(line.audio);
      }
    }
  }
  return { problems, placeholders, audioFiles };
}
