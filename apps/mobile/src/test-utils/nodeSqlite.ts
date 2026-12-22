/**
 * Test-only adapter: wraps Node's built-in SQLite so the app's real SQL
 * (migrations, profile CHECKs, pack import) runs against a real SQLite engine
 * in Jest. Implements only the expo-sqlite methods the app uses.
 */
const { DatabaseSync } = require('node:sqlite');

type Param = string | number | null;

export function createTestDb() {
  const raw = new DatabaseSync(':memory:');
  const flat = (params: unknown[]): Param[] => (params.length === 1 && Array.isArray(params[0]) ? params[0] : params) as Param[];
  const db = {
    raw,
    async execAsync(sql: string) {
      raw.exec(sql);
    },
    async runAsync(sql: string, ...params: unknown[]) {
      const r = raw.prepare(sql).run(...flat(params));
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    async getFirstAsync<T>(sql: string, ...params: unknown[]): Promise<T | null> {
      return (raw.prepare(sql).get(...flat(params)) as T) ?? null;
    },
    async getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]> {
      return raw.prepare(sql).all(...flat(params)) as T[];
    },
    async withExclusiveTransactionAsync(task: (txn: unknown) => Promise<void>) {
      raw.exec('BEGIN');
      try {
        await task(db);
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db;
}
