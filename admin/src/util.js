// Small pure helpers (tested in tests/util.test.mjs).

/** Builds a DOM element. Text always goes in as text, never as HTML. */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const REASONS = {
  wrong_pronunciation: 'Wrong word or pronunciation',
  offensive: 'Offensive or rude',
  sexual: 'Sexual content',
  child_safety: 'Not safe for children',
  spam: 'Spam or noise',
  other: 'Something else',
};

export const ACTIONS = {
  approve_submission: 'Approved a recording',
  reject_submission: 'Rejected a recording',
  hide_clip: 'Kept a clip hidden',
  restore_clip: 'Restored a clip',
  remove_clip: 'Removed a clip for good',
  dismiss_report: 'Dismissed a report',
  ban_user: 'Banned a contributor',
  unban_user: 'Unbanned a contributor',
  set_config: 'Changed a setting',
};

export function seconds(ms) {
  const n = Number(ms);
  return Number.isFinite(n) && n > 0 ? `${(n / 1000).toFixed(1)} s` : '–';
}

export function when(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

/** A one-time code from an authenticator app: 6 digits. */
export function cleanCode(text) {
  const digits = String(text ?? '').replace(/\D/g, '');
  return /^\d{6}$/.test(digits) ? digits : null;
}

/** Only public-bucket paths the publish workflow creates. */
export function publicAudioUrl(projectUrl, path) {
  if (typeof path !== 'string' || !/^community\/[A-Za-z0-9_-]{1,64}\/[0-9a-f-]{36}\.m4a$|^community\/[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9_.-]{1,80}$/.test(path) || path.includes('..')) {
    return null;
  }
  return `${projectUrl}/storage/v1/object/public/audio/${path}`;
}

/** What the word says, from the app's content pack bundled at build time. */
export function describeEntry(entries, id) {
  const e = Object.hasOwn(entries, id) ? entries[id] : null;
  if (!e) return { english: `(unknown word ${id})`, kanuri: null };
  return { english: e.english, kanuri: e.kanuri && !/^\[KANURI/.test(e.kanuri) ? e.kanuri : null };
}
