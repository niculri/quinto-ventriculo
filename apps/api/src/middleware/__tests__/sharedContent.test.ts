// The shared cache with the machine's own (gzipped, and with those who wait for the first): what each browser gets.
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { compressedCache } from '../../adapters/memory/compressedCache';
import { ADMIN, NOW, cacheApp } from '../../test/cacheApp';
import { CACHE_HEADER } from '../sharedContent';

const machine = () => cacheApp({ contentCache: compressedCache(1_000_000, () => NOW) });
const NOTE = '/api/notes/ap-anatomia-2';

describe('the shared cache, gzipped', () => {
  it('goes out as it is kept to a browser that takes it, and decompressed to the rest', async () => {
    const { get } = machine();
    const first = await (await get(NOTE)).text();
    const zipped = await get(NOTE, 'beto', { 'Accept-Encoding': 'br, gzip' });
    expect(zipped.headers.get(CACHE_HEADER)).toBe('hit');
    expect(zipped.headers.get('Content-Encoding')).toBe('gzip');
    expect(gunzipSync(await zipped.arrayBuffer()).toString()).toBe(first);
    const plain = await get(NOTE, 'beto');
    expect(plain.headers.get('Content-Encoding')).toBeNull();
    expect(await plain.text()).toBe(first);
    for (const r of [zipped, plain]) expect(r.headers.get('Vary')).toContain('Accept-Encoding');
  });

  it('reads once for a whole class that opens the same at the same time', async () => {
    const { get, reads } = machine();
    const all = await Promise.all(
      Array.from({ length: 30 }, async (_, i) => get(NOTE, `a${String(i)}`)),
    );
    expect(all.map((r) => r.status)).toEqual(Array(30).fill(200));
    expect(reads.note).toBe(1);
  });

  it('does not leave the others waiting for one that failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fails = true;
    const { get } = cacheApp({
      contentCache: compressedCache(1_000_000, () => NOW),
      signer: {
        signHtml: () => {
          if (!fails) return Promise.resolve('');
          fails = false;
          return Promise.reject(new Error('once'));
        },
      } as never,
    });
    const both = await Promise.all([get(NOTE, 'ana'), get(NOTE, 'beto')]);
    expect(both.map((r) => r.status)).toEqual([500, 200]);
    vi.restoreAllMocks();
  });

  it('never goes through it in the admin mode', async () => {
    const { get } = machine();
    const r = await get(NOTE, ADMIN, { 'X-QV-Preview': 'draft' });
    expect(r.headers.get(CACHE_HEADER)).toBeNull();
  });
});
