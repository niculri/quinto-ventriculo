// The randomness of the tests: `Math.random`, `crypto` and `node:crypto` give a series that depends only on the seed.
import nodeCrypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { once } from './shared';

/** Where the series goes. */
const series = once('series', () => ({ state: 0 }));

/** FNV-1a: a 32-bit number that depends on the whole text. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Starts the series that belongs to `seed`. */
export function seedRandom(seed: string): void {
  series.state = hash(seed);
}

/** The next number of the series (mulberry32), from 0 to 1 without reaching it. */
function next(): number {
  const state = (series.state + 0x6d2b79f5) | 0;
  series.state = state;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}

function fill<T extends ArrayBufferView>(view: T): T {
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(next() * 256);
  return view;
}

function uuid() {
  const bytes = fill(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Buffer.from(bytes).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as const;
}

/** Replaces every source of randomness the code can reach. */
export function fixRandom(): void {
  Math.random = next;
  Object.defineProperties(globalThis.crypto, {
    getRandomValues: { value: fill, configurable: true, writable: true },
    randomUUID: { value: uuid, configurable: true, writable: true },
  });
  Object.assign(nodeCrypto, {
    randomUUID: uuid,
    randomBytes: (size: number) => Buffer.from(fill(new Uint8Array(size))),
  });
  syncBuiltinESMExports();
}
