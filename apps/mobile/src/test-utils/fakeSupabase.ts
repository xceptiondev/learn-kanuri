/* eslint-disable security/detect-object-injection, security/detect-possible-timing-attacks -- test-only fake; keys come from the app's own fixed table and column names */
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

  function from(table: string) {
    const filters: [string, unknown][] = [];
    let range: [number, number] | null = null;
    const run = () => {
      const offline = down();
      if (offline) return offline;
      if (!owner()) return fail('permission denied');
      let out = server.rows(table).filter((r) => ownsRow(table, r));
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
      async insert(input: Row | Row[]) {
        const offline = down();
        if (offline) return offline;
        const list = Array.isArray(input) ? input : [input];
        if (!owner() || list.some((r) => r.user_id !== owner())) return fail('permission denied');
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
    async rpc(name: string) {
      if (name !== 'delete_my_account' || !owner()) return fail('permission denied');
      const me = owner();
      for (const [t, list] of server.tables) server.tables.set(t, list.filter((r) => r.user_id !== me && r.id !== me));
      for (const [e, id] of server.emails) if (id === me) server.emails.delete(e);
      return { data: null, error: null };
    },
  };
  return client;
}
