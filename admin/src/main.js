import { createClient } from '@supabase/supabase-js';

import entries from './entries.json';
import { ACTIONS, cleanCode, describeEntry, h, publicAudioUrl, REASONS, seconds, when } from './util.js';

// Public values (the same ones inside the app). Everything staff can do is
// checked again on the server: staff role + authenticator code (aal2).
const PROJECT_URL = 'https://fkeoekcwxglutuzzfixy.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_O0wLWTWCKpzqeI62U_BHBQ_J6jmCAU8';
const IDLE_MS = 30 * 60 * 1000;

// The session lives only as long as this browser tab (sessionStorage).
const sb = createClient(PROJECT_URL, PUBLISHABLE_KEY, {
  auth: { storage: window.sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

const root = document.getElementById('app');
const show = (...nodes) => root.replaceChildren(...nodes);
const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
const say = (text, kind = '') => {
  status.textContent = text;
  status.className = `status ${kind}`;
};

async function call(fn, args) {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

// ---------- Sign in: password, then authenticator code ----------------------
function signInView(message = '') {
  const email = h('input', { type: 'email', id: 'email', autocomplete: 'username', required: true });
  const password = h('input', { type: 'password', id: 'password', autocomplete: 'current-password', required: true });
  const form = h(
    'form',
    {
      onsubmit: async (e) => {
        e.preventDefault();
        say('Signing in…');
        const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
        password.value = '';
        if (error) return say('Sign-in failed. Check the email and password.', 'bad');
        await route();
      },
    },
    h('label', { for: 'email' }, 'Email'),
    email,
    h('label', { for: 'password' }, 'Password'),
    password,
    h('button', { type: 'submit' }, 'Sign in'),
  );
  show(h('main', { class: 'narrow' }, h('h1', {}, 'Learn Kanuri — staff'), message ? h('p', {}, message) : null, form, status));
}

async function secondFactorView() {
  const { data: factors, error } = await sb.auth.mfa.listFactors();
  if (error) return signInView('Could not check your authenticator. Please sign in again.');
  const verified = (factors?.totp ?? []).filter((f) => f.status === 'verified');
  const codeInput = h('input', { id: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 8, required: true });

  let factorId = verified[0]?.id;
  let setup = null;
  if (!factorId) {
    // First sign-in: set up an authenticator app (Google Authenticator, Authy, 2FAS…).
    for (const f of factors?.all ?? []) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
    const enrolled = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Learn Kanuri admin' });
    if (enrolled.error) return signInView('Could not start authenticator setup. Ask the project owner to check that MFA is on.');
    factorId = enrolled.data.id;
    setup = h(
      'div',
      { class: 'setup' },
      h('p', {}, 'Scan this with an authenticator app on your phone, then type the 6-digit code it shows.'),
      h('img', { src: enrolled.data.totp.qr_code, alt: 'QR code for your authenticator app', width: 200, height: 200 }),
      h('p', { class: 'small' }, 'Or enter this key by hand: ', h('code', {}, enrolled.data.totp.secret)),
    );
  }

  const form = h(
    'form',
    {
      onsubmit: async (e) => {
        e.preventDefault();
        const code = cleanCode(codeInput.value);
        if (!code) return say('Enter the 6-digit code from your authenticator app.', 'bad');
        say('Checking…');
        const { error: err } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
        codeInput.value = '';
        if (err) return say('That code did not work. Codes change every 30 seconds — try the current one.', 'bad');
        await route();
      },
    },
    h('label', { for: 'code' }, 'Authenticator code'),
    codeInput,
    h('button', { type: 'submit' }, 'Continue'),
    h('button', { type: 'button', class: 'link', onclick: signOut }, 'Sign out'),
  );
  show(h('main', { class: 'narrow' }, h('h1', {}, 'Two-step sign-in'), setup, form, status));
}

async function signOut() {
  await sb.auth.signOut();
  signInView('You are signed out.');
}

// ---------- Dashboard ----------------------------------------------------------
const TABS = { queue: 'Review queue', reports: 'Reports', clips: 'Published clips', settings: 'Settings', audit: 'Audit log' };
let tab = 'queue';

function shell(content, roles) {
  const nav = h(
    'nav',
    { 'aria-label': 'Sections' },
    Object.entries(TABS).map(([k, label]) =>
      h('button', { class: k === tab ? 'tab active' : 'tab', 'aria-current': k === tab ? 'page' : null, onclick: () => open(k) }, label),
    ),
    h('button', { class: 'tab right', onclick: signOut }, 'Sign out'),
  );
  show(h('header', {}, h('strong', {}, 'Learn Kanuri — staff'), h('span', { class: 'small' }, ` (${roles.join(', ')})`)), nav, h('main', {}, status, content));
}

function wordBlock(entryId) {
  const w = describeEntry(entries, entryId);
  return h('div', { class: 'word' }, h('span', { class: 'kanuri' }, w.kanuri ?? 'Kanuri not checked yet'), h('span', {}, ` — ${w.english} `), h('code', {}, entryId));
}

async function pendingPlayer(path) {
  const { data, error } = await sb.storage.from('submissions').createSignedUrl(path, 300);
  if (error || !data?.signedUrl) return h('span', { class: 'bad' }, 'Could not load the recording');
  return h('audio', { controls: true, preload: 'none', src: data.signedUrl });
}

async function queueView(roles) {
  const rows = await call('staff_queue');
  const list = h('div', { class: 'list' });
  if (!rows.length) list.append(h('p', {}, 'Nothing waiting. 🎉'));
  for (const r of rows) {
    const note = h('input', { 'aria-label': 'Note (optional, kept private)', placeholder: 'Note (optional, kept private)', maxlength: 500 });
    const decide = async (approve) => {
      try {
        await call('moderate_submission', { p_submission_id: r.id, p_approve: approve, p_note: note.value.trim() || null });
        say(approve ? 'Approved. It will be cleaned and published within about 15 minutes.' : 'Rejected. The file will be deleted.', 'good');
        await open('queue');
      } catch (e) {
        say(e.message, 'bad');
      }
    };
    const ban = async () => {
      if (!confirm('Ban this contributor? Their waiting recordings are rejected and their published ones hidden.')) return;
      try {
        await call('staff_ban_contributor', { p_submission_id: r.id, p_ban: true, p_note: note.value.trim() || null });
        say('Contributor banned.', 'good');
        await open('queue');
      } catch (e) {
        say(e.message, 'bad');
      }
    };
    list.append(
      h(
        'article',
        { class: 'card' },
        wordBlock(r.entry_id),
        await pendingPlayer(r.storage_path),
        h(
          'p',
          { class: 'small' },
          `${seconds(r.duration_ms)} · sent ${when(r.created_at)} · credit: ${r.credit_name ?? 'none'} · `,
          `this person: ${r.contributor_submissions} sent, ${r.contributor_rejected} rejected`,
        ),
        note,
        h(
          'div',
          { class: 'buttons' },
          h('button', { class: 'good', onclick: () => decide(true) }, 'Approve'),
          h('button', { class: 'bad', onclick: () => decide(false) }, 'Reject'),
          h('button', { class: 'link', onclick: ban }, 'Ban contributor'),
        ),
      ),
    );
  }
  shell(h('section', {}, h('h2', {}, `Review queue (${rows.length})`), h('p', { class: 'small' }, 'Check that it is the right word, clearly said, with nobody else and nothing private in the background.'), list), roles);
}

async function reportsView(roles) {
  const rows = await call('staff_reports');
  const list = h('div', { class: 'list' });
  if (!rows.length) list.append(h('p', {}, 'No open reports.'));
  for (const r of rows) {
    const note = h('input', { 'aria-label': 'Note (optional, kept private)', placeholder: 'Note (optional, kept private)', maxlength: 500 });
    const resolve = async (decision) => {
      if (decision === 'remove' && !confirm('Remove this clip for good? This cannot be undone.')) return;
      try {
        await call('staff_resolve_clip', { p_clip_id: r.clip_id, p_decision: decision, p_note: note.value.trim() || null });
        say({ restore: 'Clip restored.', hide: 'Clip stays hidden.', remove: 'Clip removed; its file will be deleted.' }[decision], 'good');
        await open('reports');
      } catch (e) {
        say(e.message, 'bad');
      }
    };
    const ban = async () => {
      if (!confirm('Ban the person who recorded this?')) return;
      try {
        await call('staff_ban_contributor', { p_clip_id: r.clip_id, p_ban: true, p_note: note.value.trim() || null });
        say('Contributor banned.', 'good');
        await open('reports');
      } catch (e) {
        say(e.message, 'bad');
      }
    };
    const url = publicAudioUrl(PROJECT_URL, r.storage_path);
    list.append(
      h(
        'article',
        { class: r.reasons.includes('child_safety') ? 'card urgent' : 'card' },
        wordBlock(r.entry_id),
        url ? h('audio', { controls: true, preload: 'none', src: url }) : h('span', { class: 'bad' }, 'Unexpected file path'),
        h(
          'p',
          { class: 'small' },
          `${r.report_count} report(s): ${r.reasons.map((x) => REASONS[x] ?? x).join(', ')} · first ${when(r.first_reported)} · `,
          r.hidden ? 'hidden from listeners now' : 'still being heard',
        ),
        note,
        h(
          'div',
          { class: 'buttons' },
          h('button', { class: 'good', onclick: () => resolve('restore') }, 'Restore (reports wrong)'),
          h('button', { onclick: () => resolve('hide') }, 'Keep hidden'),
          h('button', { class: 'bad', onclick: () => resolve('remove') }, 'Remove for good'),
          h('button', { class: 'link', onclick: ban }, 'Ban contributor'),
        ),
      ),
    );
  }
  shell(h('section', {}, h('h2', {}, `Reports (${rows.length})`), list), roles);
}

let clipFilter = '';

async function clipsView(roles) {
  const filter = h('input', { 'aria-label': 'Word id, e.g. K0001', placeholder: 'Word id, e.g. K0001 (blank for all)', value: clipFilter, maxlength: 64 });
  const search = h(
    'form',
    {
      onsubmit: async (e) => {
        e.preventDefault();
        clipFilter = filter.value.trim();
        await open('clips');
      },
    },
    filter,
    h('button', { type: 'submit' }, 'Show'),
  );
  const rows = await call('staff_published_clips', { p_entry_id: clipFilter || null });
  const list = h('div', { class: 'list' });
  if (!rows.length) list.append(h('p', {}, 'No published clips.'));
  for (const r of rows) {
    const remove = async () => {
      if (!confirm('Remove this clip for good? This cannot be undone.')) return;
      try {
        await call('staff_resolve_clip', { p_clip_id: r.clip_id, p_decision: 'remove', p_note: 'removed from published list' });
        say('Clip removed; its file will be deleted.', 'good');
        await open('clips');
      } catch (e) {
        say(e.message, 'bad');
      }
    };
    const url = publicAudioUrl(PROJECT_URL, r.storage_path);
    list.append(
      h(
        'article',
        { class: 'card' },
        wordBlock(r.entry_id),
        url ? h('audio', { controls: true, preload: 'none', src: url }) : h('span', { class: 'bad' }, 'Unexpected file path'),
        h('p', { class: 'small' }, `${seconds(r.duration_ms)} · published ${when(r.created_at)} · credit: ${r.credit_name ?? 'none'}${r.hidden ? ' · hidden' : ''}`),
        h('div', { class: 'buttons' }, h('button', { class: 'bad', onclick: remove }, 'Remove for good')),
      ),
    );
  }
  shell(h('section', {}, h('h2', {}, `Published clips (${rows.length}${rows.length === 200 ? '+' : ''})`), search, list), roles);
}

async function settingsView(roles) {
  const { data } = await sb.from('app_config').select('value').eq('key', 'community_uploads').maybeSingle();
  const on = data?.value === true;
  const toggle = async () => {
    if (!confirm(on ? 'Pause community recording for everyone?' : 'Let people record again?')) return;
    try {
      await call('staff_set_uploads', { p_enabled: !on });
      say(on ? 'Recording paused.' : 'Recording is on.', 'good');
      await open('settings');
    } catch (e) {
      say(e.message, 'bad');
    }
  };
  shell(
    h(
      'section',
      {},
      h('h2', {}, 'Settings'),
      h('p', {}, 'Community recording is ', h('strong', {}, on ? 'ON' : 'PAUSED'), '.'),
      h('p', { class: 'small' }, 'Pause it at once if the queue is flooded or something goes wrong. Listening keeps working.'),
      h('button', { class: on ? 'bad' : 'good', onclick: toggle }, on ? 'Pause recording' : 'Turn recording on'),
    ),
    roles,
  );
}

async function auditView(roles) {
  const rows = await call('staff_audit_log');
  const table = h(
    'table',
    {},
    h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'Action'), h('th', {}, 'By'), h('th', {}, 'Note'))),
    h(
      'tbody',
      {},
      rows.map((r) =>
        h('tr', {}, h('td', {}, when(r.created_at)), h('td', {}, ACTIONS[r.action] ?? r.action), h('td', {}, r.by_me ? 'you' : 'other staff'), h('td', {}, r.note ?? '')),
      ),
    ),
  );
  shell(h('section', {}, h('h2', {}, 'Audit log (latest 200)'), h('p', { class: 'small' }, 'Every staff action is recorded here and cannot be changed.'), table), roles);
}

const VIEWS = { queue: queueView, reports: reportsView, clips: clipsView, settings: settingsView, audit: auditView };
let currentRoles = [];

async function open(next) {
  tab = next;
  say('');
  try {
    await VIEWS[tab](currentRoles);
  } catch (e) {
    if (/authenticator|not authorized|JWT|expired/i.test(e.message)) return route();
    shell(h('p', { class: 'bad' }, `Something went wrong: ${e.message}`), currentRoles);
  }
}

// ---------- Routing by sign-in state ---------------------------------------------
async function route() {
  const { data: session } = await sb.auth.getSession();
  if (!session.session) return signInView();
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') return secondFactorView();
  const who = await call('staff_whoami').catch(() => null);
  const roles = who?.[0]?.roles ?? [];
  if (!roles.some((r) => r === 'admin' || r === 'moderator')) {
    await sb.auth.signOut();
    return signInView('This account is not a moderator. Ask the project owner to add the role.');
  }
  currentRoles = roles;
  return open(tab);
}

// Sign out after 30 minutes without activity.
let idle;
const bump = () => {
  clearTimeout(idle);
  idle = setTimeout(() => void signOut(), IDLE_MS);
};
for (const ev of ['click', 'keydown', 'pointermove']) window.addEventListener(ev, bump, { passive: true });
bump();

void route();
