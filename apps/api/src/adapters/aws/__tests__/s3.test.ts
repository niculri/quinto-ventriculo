// The media store on S3, with a client that answers what the test says.
import { NoSuchKey, NotFound } from '@aws-sdk/client-s3';
import type { S3Client } from '@aws-sdk/client-s3';
import { describe, expect, it, vi } from 'vitest';
import { s3Check, s3Store } from '../s3';

const meta = { message: '', $metadata: {} };
function storeThat(answer: () => unknown) {
  const send = vi.fn((_: { input: object }) => Promise.resolve().then(answer));
  return { send, store: s3Store({ send } as unknown as S3Client, 'photos') };
}
const fails = (e: Error) => () => {
  throw e;
};

describe('s3Store', () => {
  it('gives an image with its type and its mark', async () => {
    const body = { transformToWebStream: () => new Response('foto').body };
    const { store, send } = storeThat(() => ({
      Body: body,
      ContentType: 'image/webp',
      ETag: '"a"',
    }));
    const image = (await store.get('a.webp'))!;
    expect(image).toMatchObject({ contentType: 'image/webp', etag: '"a"' });
    expect(await new Response(image.body as ReadableStream).text()).toBe('foto');
    expect(send.mock.calls[0]![0].input).toEqual({ Bucket: 'photos', Key: 'a.webp' });
    expect(await storeThat(() => ({ Body: body })).store.get('b')).not.toHaveProperty('etag');
  });

  it('tells an image that is not there from a bucket that fails', async () => {
    const missing = storeThat(fails(new NoSuchKey(meta))).store;
    expect(await missing.get('x')).toBeNull();
    const absent = storeThat(fails(new NotFound(meta))).store;
    expect(await absent.has!('x')).toBe(false);
    const down = storeThat(fails(new Error('down'))).store;
    await expect(down.get('x')).rejects.toThrow('down');
    await expect(down.has!('x')).rejects.toThrow('down');
    await expect(s3Check(down)(new AbortController().signal)).rejects.toThrow('down');
    expect(await storeThat(() => ({})).store.has!('x')).toBe(true);
  });

  it('lists a folder by pages', async () => {
    const page = { Contents: [{ Key: 'f/a' }, {}], NextContinuationToken: 'next' };
    const { store, send } = storeThat(() => page);
    expect(await store.list!({ folder: 'f/', startAfter: 'f/0' })).toEqual({
      keys: ['f/a'],
      cursor: 'next',
    });
    await store.list!({ folder: 'f/', cursor: 'next' });
    await store.list!({ folder: 'f/' });
    const base = { Bucket: 'photos', Prefix: 'f/', Delimiter: '/' };
    expect(send.mock.calls.map(([c]) => c.input)).toEqual([
      { ...base, StartAfter: 'f/0' },
      { ...base, ContinuationToken: 'next' },
      base,
    ]);
    expect(await storeThat(() => ({})).store.list!({ folder: 'g/' })).toEqual({
      keys: [],
      cursor: null,
    });
  });
});
