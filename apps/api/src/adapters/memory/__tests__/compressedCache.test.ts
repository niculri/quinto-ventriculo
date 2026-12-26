// The machine's cache: gzipped, up to a size, and one read for everybody who asks at the same time.
import { randomBytes } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compressedCache } from '../compressedCache';
import type { CompressedCache } from '../compressedCache';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const json = (body: string) =>
  new Response(body, { headers: { 'Content-Type': 'application/json' } });
async function read(cache: CompressedCache, key: string) {
  const hit = await cache.match(key);
  if (!hit) {
    cache.release!(key);
    return null;
  }
  expect(hit.gzipped).toBe(true);
  return gunzipSync(await new Response(hit.body).arrayBuffer()).toString();
}

describe('compressedCache', () => {
  it('keeps an answer, smaller, until its time ends', async () => {
    let now = 0;
    const cache = compressedCache(1_000_000, () => now);
    const body = 'músculo '.repeat(1000);
    await cache.put('a', json(body), 10);
    expect(await read(cache, 'a')).toBe(body);
    expect(await cache.match('a')).toMatchObject({ contentType: 'application/json' });
    expect(cache.size()).toBeLessThan(500);
    now = 10;
    expect(await read(cache, 'a')).toBeNull();
    expect(cache.size()).toBe(0);
    await cache.put('b', new Response(new Uint8Array(3)), 10);
    expect(await cache.match('b')).toMatchObject({ contentType: 'application/octet-stream' });
  });

  it('full, lets go first of what nobody asked for', async () => {
    const cache = compressedCache(3000, () => 0);
    const big = () => new Response(randomBytes(1000));
    await cache.put('a', big(), 10);
    await cache.put('b', big(), 10);
    await cache.match('a');
    await cache.put('c', big(), 10);
    expect([!!(await cache.match('a')), !!(await cache.match('c'))]).toEqual([true, true]);
    expect(await read(cache, 'b')).toBeNull();
    await cache.put('a', big(), 10);
    expect(cache.size()).toBeLessThanOrEqual(3000);
  });

  it('makes the others wait for the one that is reading', async () => {
    const cache = compressedCache(1_000_000, () => 0);
    expect(await cache.match('a')).toBeNull();
    const others = [read(cache, 'a'), read(cache, 'a')];
    await cache.put('a', json('listo'), 10);
    expect(await Promise.all(others)).toEqual(['listo', 'listo']);
  });

  it('lets them go on alone when that one fails or takes too long', async () => {
    const cache = compressedCache(1_000_000, () => 0);
    await cache.match('a');
    const second = cache.match('a');
    cache.release!('a');
    expect(await second).toBeNull();
    await cache.match('b');
    const slow = cache.match('b');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await slow).toBeNull();
  });

  it('counts the keys too, and does not keep one somebody made up', async () => {
    const cache = compressedCache(1_000_000, () => 0);
    await cache.put('a'.repeat(1000), json('x'), 10);
    expect(cache.size()).toBeGreaterThan(2000);
    const long = 'a'.repeat(2001);
    await cache.put(long, json('x'), 10);
    expect([await cache.match(long), await cache.match(long)]).toEqual([null, null]);
  });

  it('goes on without an answer it cannot keep', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const cache = compressedCache(1_000_000, () => 0);
    const used = json('x');
    await used.text();
    await cache.put('a', used, 10);
    expect(await cache.match('a')).toBeNull();
  });
});
