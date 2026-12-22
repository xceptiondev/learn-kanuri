import * as Crypto from 'expo-crypto';

/** Uniform integer in [0, maxExclusive) from the platform CSPRNG (no Math.random). */
export function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 256) {
    throw new RangeError('maxExclusive must be an integer in 1..256');
  }
  const limit = 256 - (256 % maxExclusive); // rejection sampling avoids modulo bias
  const buf = new Uint8Array(1);
  for (;;) {
    Crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % maxExclusive;
  }
}
