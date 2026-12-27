import * as SecureStore from 'expo-secure-store';

/**
 * Session storage for the Supabase client, kept in the Android Keystore-backed
 * secure store (never in plain files or SQLite). Secure store values should
 * stay under about 2 KB, and a session is larger, so each value is split into
 * numbered chunks. Keys may only use letters, digits, '.', '-' and '_'.
 */
export const CHUNK = 1800;
const MAX_CHUNKS = 16;
const SAFE_KEY = /^[A-Za-z0-9._-]{1,100}$/;

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

interface Backend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
}

const secureBackend: Backend = {
  get: (k) => SecureStore.getItemAsync(k),
  set: (k, v) => SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }),
  del: (k) => SecureStore.deleteItemAsync(k),
};

function check(key: string): string {
  if (!SAFE_KEY.test(key)) throw new Error('Unsupported storage key');
  return key;
}

export function chunkedStore(backend: Backend = secureBackend): KeyValueStore {
  const countKey = (k: string) => `${check(k)}.n`;
  const partKey = (k: string, i: number) => `${check(k)}.${i}`;

  async function clear(key: string): Promise<void> {
    const n = Number(await backend.get(countKey(key))) || 0;
    for (let i = 0; i < Math.min(n, MAX_CHUNKS); i += 1) await backend.del(partKey(key, i));
    await backend.del(countKey(key));
  }

  return {
    async getItem(key) {
      const n = Number(await backend.get(countKey(key)));
      if (!Number.isInteger(n) || n < 1 || n > MAX_CHUNKS) return null;
      const parts: string[] = [];
      for (let i = 0; i < n; i += 1) {
        const part = await backend.get(partKey(key, i));
        if (part === null) return null; // half-written value: treat as signed out
        parts.push(part);
      }
      return parts.join('');
    },
    async setItem(key, value) {
      const n = Math.max(1, Math.ceil(value.length / CHUNK));
      if (n > MAX_CHUNKS) throw new Error('Value too large for secure storage');
      await clear(key);
      for (let i = 0; i < n; i += 1) await backend.set(partKey(key, i), value.slice(i * CHUNK, (i + 1) * CHUNK));
      await backend.set(countKey(key), String(n));
    },
    async removeItem(key) {
      await clear(key);
    },
  };
}
