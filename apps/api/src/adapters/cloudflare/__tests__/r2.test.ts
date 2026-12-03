// Tests for the media store on R2: what a missing object, a typeless one, a head and a listing answer.
import { describe, expect, it } from 'vitest';
import { r2Store } from '../r2';

const bucket = (objects: Record<string, { contentType?: string; etag: string }>) => {
  const calls: string[] = [];
  const r2 = {
    get: async (key: string) => {
      calls.push(`get ${key}`);
      const o = objects[key];
      return o
        ? {
            body: new ReadableStream(),
            httpEtag: o.etag,
            httpMetadata: o.contentType ? { contentType: o.contentType } : undefined,
          }
        : null;
    },
    head: async (key: string) => {
      calls.push(`head ${key}`);
      return objects[key] ? {} : null;
    },
  } as unknown as R2Bucket;
  return { r2, calls };
};

describe('r2Store', () => {
  it('an object that is not there is null, and one without a type is bytes', async () => {
    const store = r2Store(
      bucket({ 'a.png': { contentType: 'image/png', etag: '"1"' }, b: { etag: '"2"' } }).r2,
    );
    expect(await store.get('nada')).toBeNull();
    expect((await store.get('a.png'))?.contentType).toBe('image/png');
    expect(await store.get('b')).toMatchObject({
      contentType: 'application/octet-stream',
      etag: '"2"',
    });
  });

  it('a listing stays in its folder, starts where it is asked and gives a cursor only while there is more', async () => {
    const asked: R2ListOptions[] = [];
    const r2 = {
      list: async (options: R2ListOptions) => {
        asked.push(options);
        return options.cursor
          ? { objects: [{ key: 'cards/c.webp' }], delimitedPrefixes: [], truncated: false }
          : {
              objects: [{ key: 'cards/a.webp' }, { key: 'cards/b.webp' }],
              delimitedPrefixes: ['cards/thumb/'],
              truncated: true,
              cursor: 'p2',
            };
      },
    } as unknown as R2Bucket;
    const store = r2Store(r2);
    expect(await store.list?.({ folder: 'cards/', startAfter: 'cards/a.web' })).toEqual({
      keys: ['cards/a.webp', 'cards/b.webp'],
      cursor: 'p2',
    });
    expect(await store.list?.({ folder: 'cards/', startAfter: 'cards/a', cursor: 'p2' })).toEqual({
      keys: ['cards/c.webp'],
      cursor: null,
    });
    await store.list?.({ folder: 'cards/' });
    const page = { prefix: 'cards/', delimiter: '/', limit: 1000 };
    expect(asked).toEqual([
      { ...page, startAfter: 'cards/a.web' },
      { ...page, cursor: 'p2' },
      page,
    ]);
  });

  it('has asks only for the head, not for the body', async () => {
    const { r2, calls } = bucket({ 'a.png': { etag: '"1"' } });
    const store = r2Store(r2);
    expect(await store.has?.('a.png')).toBe(true);
    expect(await store.has?.('nada')).toBe(false);
    expect(calls).toEqual(['head a.png', 'head nada']);
  });
});
