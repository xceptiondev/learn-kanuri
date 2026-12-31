/* eslint-disable security/detect-object-injection -- test-only fake; keys come from the app's own fixed table and column names */
/**
 * Test-only stand-in for the Supabase client: an in-memory server with the
 * same rules the real database enforces for the app (own rows only, upsert by
 * key, delete_my_account removes the caller's rows). Implements only the calls
 * the app makes.
 */
type Row = Record<string, unknown>;

const KEYS: Record<string, string[]> = {
  sync_lessons: ['user_id', 'lesson_id'],
  sync_reviews: ['user_id', 'entry_id'],
  sync_saved: ['user_id', 'entry_id'],
  sync_days: ['user_id', 'day'],
  sync_stories: ['user_id', 'story_id'],
  profiles: ['id'],
};

export function createFakeServer() {
  const tables = new Map<string, Row[]>();
  const rows = (t: string) => {
    if (!tables.has(t)) tables.set(t, []);
    return tables.get(t) as Row[];
  };
  const emails = new Map<string, string>(); // email -> user id
  const sentCodes = new Map<string, string>();
  const sentLinks = new Map<string, string>(); // token hash -> email
  return { tables, rows, emails, sentCodes, sentLinks, offline: false };
}
export type FakeServer = ReturnType<typeof createFakeServer>;

export function createFakeClient(server: FakeServer) {
  let session: { user: { id: string; email: string; created_at: string } } | null = null;
  const listeners = new Set<(e: string, s: typeof session) => void>();
  const emit = (e: string) => listeners.forEach((fn) => fn(e, session));
  const owner = () => session?.user.id ?? null;
  const fail = (message: string) => ({ data: null, error: { message } });
  const down = () => (server.offline ? fail('network request failed') : null);

  const ownsRow = (table: string, r: Row) => (table === 'profiles' ? r.id === owner() : r.user_id === owner());
  /** What each table lets the caller read, as the real row-level security does. */
  const readable = (table: string, r: Row) => {
    switch (table) {
      case 'app_config':
        return true;
      case 'audio_clips':
        return (
          r.status === 'published' &&
          r.hidden_pending_review !== true &&
          !server.rows('blocks').some((b) => b.blocker_id === owner() && b.blocked_id === r.contributor_id)
        );
      default:
        return ownsRow(table, r);
    }
  };
  const PUBLIC_TABLES = new Set(['app_config', 'audio_clips']);

  function from(table: string) {
    const filters: [string, unknown][] = [];
    let range: [number, number] | null = null;
    const run = () => {
      const offline = down();
      if (offline) return offline;
      if (!owner() && !PUBLIC_TABLES.has(table)) return fail('permission denied');
      let out = server.rows(table).filter((r) => readable(table, r));
      for (const [k, v] of filters) out = out.filter((r) => r[k] === v);
      if (range) out = out.slice(range[0], range[1] + 1);
      return { data: out.map((r) => ({ ...r })), error: null };
    };
    const query = {
      select: () => query,
      eq: (k: string, v: unknown) => {
        filters.push([k, v]);
        return query;
      },
      range: (a: number, b: number) => {
        range = [a, b];
        return query;
      },
      order: () => query,
      limit: (n: number) => {
        range = [0, n - 1];
        return query;
      },
      maybeSingle: async () => {
        const r = run();
        return { data: r.data?.[0] ?? null, error: r.error };
      },
      then: (resolve: (v: unknown) => void) => resolve(run()),
    };
    return {
      ...query,
      async upsert(input: Row | Row[], opts?: { ignoreDuplicates?: boolean }) {
        const offline = down();
        if (offline) return offline;
        const list = Array.isArray(input) ? input : [input];
        if (!owner() || list.some((r) => !ownsRow(table, r))) return fail('new row violates row-level security policy');
        const keys = KEYS[table] ?? [];
        for (const r of list) {
          const all = server.rows(table);
          const i = all.findIndex((x) => keys.every((k) => x[k] === r[k]));
          if (i < 0) all.push({ ...r });
          else if (!opts?.ignoreDuplicates) all.splice(i, 1, { ...all[i], ...r });
        }
        return { data: null, error: null };
      },
      update(patch: Row) {
        return {
          eq: async (k: string, v: unknown) => {
            if (!owner()) return fail('permission denied');
            for (const r of server.rows(table)) if (r[k] === v && ownsRow(table, r)) Object.assign(r, patch);
            return { data: null, error: null };
          },
        };
      },
      async insert(input: Row | Row[]) {
        const offline = down();
        if (offline) return offline;
        const list = Array.isArray(input) ? input : [input];
        const who = (r: Row) => (table === 'reports' ? r.reporter_id : r.user_id);
        if (!owner() || list.some((r) => who(r) !== owner())) return fail('permission denied');
        if (table === 'reports') {
          for (const r of list) {
            if (server.rows('reports').some((x) => x.reporter_id === r.reporter_id && x.clip_id === r.clip_id))
              return fail('duplicate key value violates unique constraint');
            if (r.reason === 'child_safety')
              for (const c of server.rows('audio_clips')) if (c.id === r.clip_id) c.hidden_pending_review = true;
          }
        }
        server.rows(table).push(...list.map((r) => ({ ...r })));
        return { data: null, error: null };
      },
    };
  }

  const client = {
    auth: {
      getSession: async () => ({ data: { session } }),
      getUser: async () => ({ data: { user: session?.user ?? null } }),
      onAuthStateChange: (fn: (e: string, s: typeof session) => void) => {
        listeners.add(fn);
        return { data: { subscription: { unsubscribe: () => listeners.delete(fn) } } };
      },
      signInWithOtp: async ({ email }: { email: string }) => {
        const offline = down();
        if (offline) return offline;
        server.sentCodes.set(email, '123456');
        server.sentLinks.set(`hash${'0'.repeat(30)}${server.sentLinks.size}`, email);
        return { data: {}, error: null };
      },
      verifyOtp: async (p: { email?: string; token?: string; token_hash?: string }) => {
        let email = p.email ?? '';
        if (p.token_hash !== undefined) {
          email = server.sentLinks.get(p.token_hash) ?? '';
          server.sentLinks.delete(p.token_hash); // links work once
          if (!email) return { data: { user: null }, error: { message: 'Email link is invalid or has expired' } };
        } else if (server.sentCodes.get(email) !== p.token) {
          return { data: { user: null }, error: { message: 'Token has expired or is invalid' } };
        }
        let id = server.emails.get(email);
        if (!id) {
          id = `00000000-0000-0000-0000-${String(server.emails.size + 1).padStart(12, '0')}`;
          server.emails.set(email, id);
        }
        session = { user: { id, email, created_at: '2026-12-26T00:00:00Z' } };
        emit('SIGNED_IN');
        return { data: { user: session.user, session }, error: null };
      },
      signOut: async () => {
        session = null;
        emit('SIGNED_OUT');
        return { error: null };
      },
      startAutoRefresh: async () => undefined,
      stopAutoRefresh: async () => undefined,
    },
    from,
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, bytes: ArrayBuffer, opts?: { upsert?: boolean }) {
            if (down()) return { data: null, error: { message: 'network request failed' } };
            const me = owner();
            if (bucket !== 'submissions' || !me || !path.startsWith(`${me}/`) || opts?.upsert)
              return { data: null, error: { message: 'new row violates row-level security policy' } };
            server.rows('storage.objects').push({ bucket_id: bucket, name: path, owner_id: me, size: bytes.byteLength });
            return { data: { path }, error: null };
          },
          getPublicUrl(path: string) {
            return { data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/${bucket}/${path}` } };
          },
        };
      },
    },
    async rpc(name: string, args: Row = {}) {
      const me = owner();
      if (name === 'submit_recording') {
        const file = server.rows('storage.objects').find((o) => o.name === args.p_path && o.owner_id === me);
        const agreed = server.rows('consent_records').some((c) => c.user_id === me && c.consent === 'contributor_agreement');
        if (!me || !agreed) return fail('recording not allowed');
        if (!file) return fail('recording file not found');
        const id = `sub-${server.rows('submissions').length + 1}`;
        server.rows('submissions').push({
          id,
          user_id: me,
          entry_id: args.p_entry_id,
          storage_path: args.p_path,
          size_bytes: file.size,
          duration_ms: args.p_duration_ms,
          credit_opt_in: args.p_credit,
          status: 'pending',
        });
        return { data: id, error: null };
      }
      if (name === 'block_clip_contributor') {
        const clip = server.rows('audio_clips').find((c) => c.id === args.p_clip_id);
        if (!me) return fail('not signed in');
        if (clip?.contributor_id && clip.contributor_id !== me) server.rows('blocks').push({ blocker_id: me, blocked_id: clip.contributor_id });
        return { data: null, error: null };
      }
      if (name !== 'delete_my_account' || !me) return fail('permission denied');
      for (const [t, list] of server.tables) server.tables.set(t, list.filter((r) => r.user_id !== me && r.id !== me));
      for (const [e, id] of server.emails) if (id === me) server.emails.delete(e);
      return { data: null, error: null };
    },
  };
  return client;
}
