// Where the card browser's index comes from: the answers kept for everybody, what is published by pieces, or the store.
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { compressedCache } from '../../adapters/memory/compressedCache';
import type { Dependencies } from '../../dependencies';
import type { ContentCache } from '../../ports/contentCache';
import { cardIndexResponse, findCardIndex } from '../cardIndex';

const A = 'fisica/certamen-1';
const HASH = 'a'.repeat(32);

function sources(contentCache: ContentCache, published: string | null) {
  const asked: string[] = [];
  const deps = {
    contentCache,
    publishing: {
      cardIndex: async () => {
        asked.push('database');
        return published;
      },
    },
    media: {
      get: async (key: string) => {
        asked.push(key);
        return null;
      },
    },
  } as unknown as Dependencies;
  return { asked, find: () => findCardIndex(deps, A, HASH) };
}
const text = async (found: Awaited<ReturnType<typeof findCardIndex>>) =>
  gunzipSync(await new Response(found!.body as ReadableStream).arrayBuffer()).toString();

it('asks the database once, and gives everybody what it kept', async () => {
  const { asked, find } = sources(
    compressedCache(1_000_000, () => 0),
    '{"a":1}',
  );
  expect([await text(await find()), await text(await find())]).toEqual(['{"a":1}', '{"a":1}']);
  expect(asked).toEqual(['database']);
});

it('compresses what a cache kept as it was', async () => {
  const plain = {
    match: async () => ({ body: new Response('{}').body!, contentType: 'application/json' }),
    put: async () => undefined,
  };
  expect(await text(await sources(plain, null).find())).toBe('{}');
});

it('looks in the store for one from before the pieces, without leaving anybody waiting', async () => {
  const { asked, find } = sources(
    compressedCache(1_000_000, () => 0),
    null,
  );
  await find();
  expect(await find()).toBeNull();
  const file = `browse/${A}/${HASH}.json.gz`;
  expect(asked).toEqual(['database', file, 'database', file]);
});

it('does not answer with an index that is not there', () => {
  const empty = { body: null as unknown as Uint8Array, contentType: 'application/json' };
  const options = { preview: false, acceptsGzip: true, vary: 'Cookie' };
  expect(() => cardIndexResponse(empty, options)).toThrow('The index has no body');
});

it('releases the cache slot if reading the index from publishing throws', async () => {
  const released: string[] = [];
  const deps = {
    contentCache: {
      match: async () => null,
      put: async () => undefined,
      release: (key: string) => released.push(key),
    },
    publishing: {
      cardIndex: async () => {
        throw new Error('db down');
      },
    },
    media: { get: async () => null },
  } as unknown as Dependencies;
  await expect(findCardIndex(deps, A, HASH)).rejects.toThrow('db down');
  expect(released).toEqual([`browse/${A}/${HASH}.json.gz`]);
});
