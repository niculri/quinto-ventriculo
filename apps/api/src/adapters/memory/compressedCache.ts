// The shared cache of the material in the machine's own memory: gzipped, up to a size, and what nobody asks for leaves
// first. While an answer is being read, the others that ask for it wait for that one instead of asking the database too.
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { ContentCache } from '../../ports/contentCache';

const compress = promisify(gzip);

/** A longer key is not kept: only somebody making them up asks for one. */
const MAX_KEY = 2000;
/** What an entry takes besides its body and its key, more or less. */
const ENTRY_BYTES = 300;

/** What a waiting request gives the first one before it reads on its own. */
const WAIT_MS = 10_000;

interface Entry {
  until: number;
  body: Uint8Array<ArrayBuffer>;
  contentType: string;
}

export interface CompressedCache extends ContentCache {
  /** Bytes in use, for the machine's log. */
  size(): number;
}

/** `now` in seconds. A Map keeps the order of entry: an answer that is used goes back to the end. */
export function compressedCache(maxBytes: number, now: () => number): CompressedCache {
  const kept = new Map<string, Entry>();
  const reading = new Map<string, { done: Promise<void>; finish: () => void }>();
  let bytes = 0;

  const weight = (key: string, entry: Entry) => entry.body.length + 2 * key.length + ENTRY_BYTES;
  const drop = (key: string) => {
    const entry = kept.get(key);
    if (entry) bytes -= weight(key, entry);
    kept.delete(key);
  };
  const live = (key: string) => {
    const entry = kept.get(key);
    if (!entry) return null;
    drop(key);
    if (entry.until <= now()) return null;
    keep(key, entry);
    return { body: new Response(entry.body).body!, contentType: entry.contentType, gzipped: true };
  };
  const keep = (key: string, entry: Entry) => {
    drop(key);
    kept.set(key, entry);
    bytes += weight(key, entry);
    for (const oldest of kept.keys()) {
      if (bytes <= maxBytes) return;
      drop(oldest);
    }
  };
  const release = (key: string) => {
    reading.get(key)?.finish();
    reading.delete(key);
  };
  const start = (key: string) => {
    const done = new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        release(key);
      }, WAIT_MS);
      reading.set(key, {
        done: Promise.resolve(),
        finish: () => {
          clearTimeout(timer);
          resolve();
        },
      });
    });
    reading.get(key)!.done = done;
  };

  return {
    async match(key) {
      if (key.length > MAX_KEY) return null;
      const hit = live(key);
      if (hit) return hit;
      const first = reading.get(key);
      if (!first) {
        start(key);
        return null;
      }
      await first.done;
      return live(key);
    },
    release,
    async put(key, answer, ttlSeconds) {
      if (key.length > MAX_KEY) return;
      try {
        const body = await compress(await answer.arrayBuffer());
        const contentType = answer.headers.get('Content-Type') ?? 'application/octet-stream';
        // (a Buffer of its own: one from Node's shared pool would hold more memory than it says)
        keep(key, { until: now() + ttlSeconds, body: new Uint8Array(body), contentType });
      } catch (e) {
        console.error(e);
      }
      release(key);
    },
    size: () => bytes,
  };
}
