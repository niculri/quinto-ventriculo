// «Atlas anatomía» to the cloud: the calls in order, the images of what changed before it, and the database's refusals.
import { describe, expect, it } from 'vitest';
import type { ProcessedImage } from '../../media/images';
import type { ImportedPlate, PlatesBundle } from '../../plates/types';
import { CloudPlates } from '../CloudPlates';
import type { ContentDatabase, ContentSchema } from '../contentDatabase';

const plate = (id: string, hash: string): ImportedPlate => ({
  id,
  bookId: 'atlas',
  slug: id.split(':')[1]!,
  plateCode: null,
  printedPage: 1,
  pdfPage: 2,
  title: null,
  section: null,
  imageKey: `plates/${id.replace(/\W/g, '').padEnd(32, '0')}.webp`,
  thumbKey: `plates/${id.replace(/\W/g, '').padEnd(32, '1')}.webp`,
  width: 10,
  height: 10,
  marks: [],
  terms: [],
  hash,
});

const bundle = (plates: ImportedPlate[]): PlatesBundle => ({
  books: [
    {
      id: 'atlas',
      title: 'Atlas',
      shortTitle: 'Atlas',
      edition: null,
      language: 'es',
      subject: 'anatomia',
      position: 0,
      hash: 'b1',
    },
  ],
  vocabulary: {
    id: 'v',
    abbreviations: {},
    synonyms: [],
    optional: [],
    exclusive: [],
    qualifiers: [],
    acronyms: {},
    known: [],
    functionWords: [],
    distinctive: [],
    related: {},
    hash: 'v1',
  },
  plates,
});

const mediaOf = (b: PlatesBundle) =>
  new Map<string, ProcessedImage>(
    b.plates
      .flatMap((p) => [p.imageKey, p.thumbKey])
      .map((key) => [
        key,
        { key, width: 1, height: 1, contentType: 'image/webp', read: async () => Buffer.from(key) },
      ]),
  );

/** `steps`: what each call of normalize_plate_terms and index_plate_terms answers, in turn. */
function fakeCloud(
  state: object,
  fail: string | null = null,
  pruned: object = { plates: 1, books: 0, normalize: [], refresh: true },
  steps: { written: number; left: number }[] = [{ written: 4, left: 0 }],
) {
  const calls: string[] = [];
  const stored = new Set<string>();
  const answers = [...steps];
  const db: ContentDatabase<ContentSchema> = {
    rpc: async (fn, args) => {
      calls.push(fn);
      if (fn === fail) return { data: null, error: { message: 'no' } };
      if (fn === 'plate_import_state') return { data: state, error: null };
      if (fn === 'save_plates')
        return { data: (args.items as ImportedPlate[]).map((p) => p.id), error: null };
      if (fn === 'save_plate_catalog') return { data: true, error: null };
      if (fn === 'refresh_plate_words')
        return { data: { words: 0, books: ['atlas'] }, error: null };
      if (fn === 'normalize_plate_terms' || fn === 'index_plate_terms')
        return { data: answers.shift() ?? { written: 0, left: 0 }, error: null };
      return { data: pruned, error: null };
    },
  };
  const store = {
    has: async (k: string) => stored.has(k),
    put: async (k: string) => void stored.add(k),
  };
  return { db, calls, stored, target: new CloudPlates({ db, store, maxBatchItems: 1 }) };
}

describe('CloudPlates', () => {
  it('sends the plates that changed, in batches, after their images', async () => {
    const b = bundle([
      plate('atlas:p-1', 'h1'),
      plate('atlas:p-2', 'h2'),
      plate('atlas:p-3', 'h3'),
    ]);
    const { calls, stored, target } = fakeCloud({
      books: { atlas: 'b1' },
      vocabulary: 'v1',
      plates: { 'atlas:p-1': 'h1', 'atlas:p-2': 'viejo', 'atlas:p-9': 'h9' },
    });
    const report = await target.save(b, mediaOf(b));
    expect(calls).toEqual([
      'plate_import_state',
      'save_plates',
      'save_plates',
      'prune_plates',
      'refresh_plate_words',
      'index_plate_terms',
    ]);
    expect(report).toMatchObject({
      changed: ['atlas:p-2', 'atlas:p-3'],
      unchanged: 1,
      removed: 1,
      termsRefreshed: 4,
      catalogChanged: false,
      mediaUploaded: 4,
    });
    expect(stored.size).toBe(4);
  });

  it('a new vocabulary or book goes first; an image already stored is not sent again', async () => {
    const b = bundle([plate('atlas:p-1', 'h1')]);
    const { calls, target } = fakeCloud({ books: {}, vocabulary: null, plates: {} });
    const media = mediaOf(b);
    await target.save(b, media);
    expect(calls).toEqual([
      'plate_import_state',
      'save_plate_catalog',
      'save_plates',
      'prune_plates',
      'refresh_plate_words',
      'index_plate_terms',
    ]);
    const second = fakeCloud({ books: {}, vocabulary: null, plates: {} });
    for (const key of media.keys()) second.stored.add(key);
    expect((await second.target.save(b, media)).mediaExisting).toBe(2);
  });

  it('calls each book again until nothing is left, and only brings the words up to date when asked', async () => {
    const b = bundle([plate('atlas:p-1', 'h1')]);
    const state = { books: { atlas: 'b1' }, vocabulary: 'v1', plates: { 'atlas:p-1': 'h1' } };
    const steps = [
      { written: 2, left: 3 },
      { written: 3, left: 0 },
      { written: 2, left: 3 },
      { written: 3, left: 0 },
    ];
    const vocabulary = fakeCloud(
      state,
      null,
      { plates: 0, books: 0, normalize: ['atlas'], refresh: true },
      steps,
    );
    expect((await vocabulary.target.save(b, mediaOf(b))).termsRefreshed).toBe(5);
    expect(vocabulary.calls).toEqual([
      'plate_import_state',
      'prune_plates',
      'normalize_plate_terms',
      'normalize_plate_terms',
      'refresh_plate_words',
      'index_plate_terms',
      'index_plate_terms',
    ]);
    const quiet = fakeCloud(state, null, { plates: 0, books: 0, normalize: [], refresh: false });
    expect((await quiet.target.save(b, mediaOf(b))).termsRefreshed).toBe(0);
    expect(quiet.calls).toEqual(['plate_import_state', 'prune_plates']);
    const stuck = fakeCloud(
      state,
      null,
      { plates: 0, books: 0, normalize: ['atlas'], refresh: true },
      [
        { written: 1, left: 3 },
        { written: 0, left: 3 },
      ],
    );
    await expect(stuck.target.save(b, mediaOf(b))).rejects.toMatchObject({
      kind: 'cloud',
      message: 'normalize_plate_terms: atlas no avanza.',
    });
  });

  it('an image the bundle lacks, or a refusal of the database, stops it', async () => {
    const b = bundle([plate('atlas:p-1', 'h1')]);
    await expect(
      fakeCloud({ books: {}, vocabulary: null, plates: {} }).target.save(b, new Map()),
    ).rejects.toMatchObject({
      kind: 'material',
    });
    await expect(
      fakeCloud({ books: {}, vocabulary: null, plates: {} }, 'save_plates').target.save(
        b,
        mediaOf(b),
      ),
    ).rejects.toMatchObject({ kind: 'cloud', message: 'save_plates: no' });
  });

  it('an image the store refuses stops the rest, and no plate is saved without its images', async () => {
    const b = bundle(Array.from({ length: 6 }, (_, i) => plate(`atlas:p-${i}`, `h${i}`)));
    const cloud = fakeCloud({ books: { atlas: 'b1' }, vocabulary: 'v1', plates: {} });
    const tried: string[] = [];
    const target = new CloudPlates({
      db: cloud.db,
      store: {
        has: async () => false,
        put: async (key) => {
          tried.push(key);
          throw new Error('the store is down');
        },
      },
      uploadConcurrency: 2,
    });
    await expect(target.save(b, mediaOf(b))).rejects.toThrow('the store is down');
    expect(tried).toHaveLength(2);
    expect(cloud.calls).toEqual(['plate_import_state']);
  });

  it('fromConfig builds it with the real clients, which only connect when they are used', () => {
    const config = {
      contentUrl: 'https://content.example.test',
      contentServiceKey: 'key',
      r2AccountId: 'acct',
      r2AccessKeyId: 'id',
      r2SecretAccessKey: 'secret',
      r2Bucket: 'bucket',
    };
    expect(CloudPlates.fromConfig(config, 'draft')).toBeInstanceOf(CloudPlates);
  });

  it('fromPiecesConfig sends plate RPCs to /api/import/plates and reports HTTP errors', async () => {
    const sent: { url: string; headers: Record<string, string>; body: string }[] = [];
    const okFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : '';
      const rawBody = typeof init?.body === 'string' ? init.body : '';
      sent.push({
        url,
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: rawBody,
      });
      const parsed = JSON.parse(rawBody) as { fn: string };
      if (parsed.fn === 'plate_import_state') {
        return new Response(
          JSON.stringify({ data: { books: { atlas: 'b1' }, vocabulary: 'v1', plates: {} } }),
        );
      }
      return new Response(
        JSON.stringify({ data: { plates: 0, books: 0, normalize: [], refresh: false } }),
      );
    }) as typeof fetch;

    const pieces = CloudPlates.fromPiecesConfig(
      {
        site: 'https://staging.quintoventriculo.cl',
        key: 'imp-key',
        login: 'Basic abc',
        region: 'sa-west-1',
        bucket: 'media',
        by: 'test',
      },
      okFetch,
    );
    const empty = bundle([]);
    const report = await pieces.save(empty, new Map());
    expect(report.removed).toBe(0);
    expect(sent[0]?.url).toBe('https://staging.quintoventriculo.cl/api/import/plates');
    expect(sent[0]?.headers.Authorization).toBe('Basic abc');

    const errWithMsg = CloudPlates.fromPiecesConfig(
      {
        site: 'https://www.quintoventriculo.cl',
        key: 'imp-key',
        login: undefined,
        region: 'sa-west-1',
        bucket: 'media',
        by: 'test',
      },
      async () =>
        new Response(JSON.stringify({ message: 'no autorizado' }), {
          status: 403,
        }),
    );
    await expect(errWithMsg.save(empty, new Map())).rejects.toMatchObject({
      kind: 'cloud',
      message: 'plate_import_state: no autorizado',
    });

    const errRaw = CloudPlates.fromPiecesConfig(
      {
        site: 'https://www.quintoventriculo.cl',
        key: 'imp-key',
        login: undefined,
        region: 'sa-west-1',
        bucket: 'media',
        by: 'test',
      },
      async () => new Response('boom', { status: 500 }),
    );
    await expect(errRaw.save(empty, new Map())).rejects.toMatchObject({
      kind: 'cloud',
      message: 'plate_import_state: HTTP 500',
    });
  });
});
