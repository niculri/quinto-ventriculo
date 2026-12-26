// The importer's target for AWS: what it sends for each piece, when it sends images, and what it says when one is refused.
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContentBundle } from '@qv/schema';
import type { AddedVersion, PieceUpload } from '@qv/schema/http';
import type { ProcessedImage } from '../../media/images';
import { PieceTarget, piecesConfigFromEnv } from '../pieces';

const bundle = {
  semesters: [{ number: 2, name: 'Segundo' }],
  courses: [
    { id: 'fisica', semester: 2, name: 'Física', emoji: '🧲', position: 1 },
    { id: 'quimica', semester: 3, name: 'Química', emoji: '🧪', position: 2 },
  ],
  assessments: [{ id: 'fisica/c1', courseId: 'fisica', name: 'Certamen 1', position: 1 }],
  notes: [{ id: 'AP-F-1', title: 'Fluidos', media: ['notes/a.webp', 'notes/b.webp'] }],
  quizzes: [{ id: 'practica', title: 'Práctica', media: [] }],
  ...{ ankiNoteTypes: [], ankiPresets: [], ankiDecks: [], ankiNotes: [] },
} as unknown as ContentBundle;

const image = (key: string) =>
  ({ key, contentType: 'image/webp', read: async () => Buffer.from(key) }) as ProcessedImage;
const media = new Map(['notes/a.webp', 'notes/b.webp'].map((k) => [k, image(k)]));

const added = (item: string, more: Partial<AddedVersion> = {}): AddedVersion => ({
  item,
  version: 1,
  created: true,
  status: 'ready',
  summary: { whole: true, added: 1, changed: 0, removed: 0, answers: 0 },
  warnings: [],
  ...more,
});

type Answer = { status: number; body: unknown };

function site(answer: (id: string, sent: number) => Answer | undefined = () => undefined) {
  const sent: { id: string; piece: PieceUpload }[] = [];
  const stored = new Set(['notes/a.webp']);
  const lines: string[] = [];
  const target = new PieceTarget({
    by: 'prueba',
    log: (line) => lines.push(line),
    store: {
      has: async (key) => stored.has(key),
      put: async (key) => void stored.add(key),
    },
    async send(id, piece) {
      sent.push({ id, piece });
      return answer(id, sent.length) ?? { status: 200, body: added(id) };
    },
  });
  return { target, sent, stored, lines };
}

afterEach(() => vi.restoreAllMocks());

describe('PieceTarget', () => {
  it('sends the courses first, each piece whole', async () => {
    const { target, sent, lines } = site();
    const report = await target.save(bundle, media);
    expect(sent.map((s) => s.id)).toEqual([
      'course:fisica',
      'course:quimica',
      'note:AP-F-1',
      'quiz:practica',
    ]);
    expect(sent[0]!.piece).toMatchObject({
      by: 'prueba',
      document: { semesterName: 'Segundo', assessments: [{ id: 'fisica/c1' }] },
    });
    expect(sent[1]!.piece.document).toMatchObject({ semesterName: '3° Semestre' });
    expect(report).toMatchObject({ changedNotes: ['AP-F-1'], changedQuizzes: ['practica'] });
    expect(lines).toContain('· Apunte «Fluidos»: versión 1');
  });

  it('sends only the courses of the assessments it is limited to, and only what it brings', async () => {
    const { target, sent } = site((id) => ({ status: 200, body: added(id, { created: false }) }));
    const scope = { notes: false, decks: false, assessments: ['fisica/c1'] };
    const report = await target.save(bundle, media, scope);
    expect(sent.map((s) => s.id)).toEqual(['course:fisica', 'quiz:practica']);
    expect(report.unchangedQuizzes).toEqual(['practica']);
    const tests = site((id) => ({ status: 200, body: added(id, { created: false }) }));
    const notes = await tests.target.save(bundle, media, { ...scope, notes: true, tests: false });
    expect(notes).toMatchObject({ unchangedNotes: ['AP-F-1'], unchangedQuizzes: [] });
  });

  it('uploads the images the site misses and sends the piece again', async () => {
    let asked = 0;
    const { target, sent, stored } = site((id) =>
      id.startsWith('note') && asked++ === 0
        ? { status: 422, body: { error: 'images_missing', message: 'Falta 1' } }
        : undefined,
    );
    const report = await target.save(bundle, media);
    expect([...stored]).toEqual(['notes/a.webp', 'notes/b.webp']);
    expect(report).toMatchObject({ mediaUploaded: 1, mediaExisting: 1 });
    expect(sent.filter((s) => s.id === 'note:AP-F-1')).toHaveLength(2);
  });

  it('stops with an image the package does not have', async () => {
    const { target } = site((id) =>
      id.startsWith('note') ? { status: 422, body: { error: 'images_missing' } } : undefined,
    );
    await expect(target.save(bundle, new Map())).rejects.toThrow('Falta la imagen notes/b.webp');
  });

  it('says what changed and what it uses that was taken off', async () => {
    const { target, lines } = site((id) => ({
      status: 200,
      body: added(id, {
        version: 3,
        summary: { whole: true, added: 2, changed: 1, removed: 0, answers: id === 'x' ? 0 : 1 },
        warnings: [{ kind: 'withdrawn_image', image: 'notes/a.webp' }],
      }),
    }));
    await target.save(bundle, media, { notes: true, decks: false, tests: false });
    expect(lines[2]).toBe(
      '· Apunte «Fluidos»: versión 3 (2 nuevas, 1 con cambios, 1 con otra respuesta o enunciado) ⚠ usa imágenes retiradas',
    );
    const same = site((id) => ({ status: 200, body: added(id, { version: 2, summary: null }) }));
    await same.target.save(bundle, media);
    expect(same.lines[0]).toBe('· Ramo «Física»: versión 2');
    const none = { whole: true, added: 0, changed: 0, removed: 0, answers: 0 };
    const whole = site((id) => ({ status: 200, body: added(id, { version: 2, summary: none }) }));
    await whole.target.save(bundle, media);
    expect(whole.lines[0]).toBe(
      '· Ramo «Física»: versión 2 (cambia el orden o los datos generales)',
    );
    const equal = { ...none, whole: false };
    const back = site((id) => ({ status: 200, body: added(id, { version: 3, summary: equal }) }));
    await back.target.save(bundle, media);
    expect(back.lines[0]).toBe('· Ramo «Física»: versión 3');
  });

  it.each([
    [{ status: 422, body: { error: 'invalid_piece', message: 'title: vacío' } }, 'title: vacío'],
    [{ status: 502, body: null }, 'respondió 502'],
  ])('stops at a piece that is refused', async (answer, said) => {
    const { target, sent } = site(() => answer);
    await expect(target.save(bundle, media)).rejects.toThrow(`course:fisica: ${said}`);
    expect(sent).toHaveLength(1);
  });
});

describe('the decks', () => {
  const IMAGE = 'cards/0123456789abcdef0123456789abcdef.webp';
  const deck = (id: string, name: string, parentId: string | null) => ({
    ...{ id, name, parentId, description: '', semester: 2, preset: 'Default', position: 0 },
    ...{ courseId: 'fisica', assessmentId: 'fisica/c1' },
  });
  const ROOT = 'R::S::Física::Certamen 1';
  const note = (guid: string, deckId: string) => ({
    ...{ guid, noteTypeId: '1', fields: { Texto: `<img data-media="${IMAGE}">` }, tags: [] },
    ...{ code: guid, version: 1, createdAt: null, hash: 'h', updatedAt: 'x', media: [IMAGE] },
    cards: [
      { ord: 0, deckId, frontHtml: `<img data-media="${IMAGE}">`, backHtml: '', sortField: '' },
    ],
  });
  const withDecks = {
    ...bundle,
    ...{ courses: [], notes: [], quizzes: [] },
    ankiNoteTypes: [
      {
        ...{ id: '1', name: 'Oclusión', kind: 'cloze', occlusion: true, fields: ['Texto'] },
        ...{ templates: [], css: '', sortField: 0 },
      },
    ],
    ankiDecks: [
      deck('9', ROOT, null),
      deck('3', `${ROOT}::Gymkana`, '9'),
      deck('2', `${ROOT}::S1 - Carpo::02 - Mano`, '4'),
      deck('4', `${ROOT}::S1 - Carpo`, '9'),
    ],
    ankiNotes: [note('b', '3'), note('a', '2')],
    ankiGymkanas: [{ deckId: '3', regions: [], sources: [] }],
  } as unknown as ContentBundle;

  it('sends what they share first, and each one with its containers and its notes', async () => {
    const { target, sent, lines } = site((id) => ({
      status: 200,
      body: added(id, id === 'deck:2' ? { status: 'needs_answer' } : { created: false }),
    }));
    const report = await target.save(withDecks, new Map());
    expect(sent.map((s) => s.id)).toEqual(['card_design:shared', 'gymkana:3', 'deck:2']);
    expect(sent[0]!.piece).not.toHaveProperty('partial');
    expect(sent[1]!.piece.document).toMatchObject({
      ...{ title: 'Gymkana', position: 1, gymkana: { deckId: '3' } },
      decks: [{ id: '9' }, { id: '3' }],
    });
    const thumb = IMAGE.replace('cards/', 'cards/thumb/');
    expect(sent[2]!.piece).toMatchObject({
      media: [IMAGE, thumb],
      document: {
        ...{ title: 'S1 - Carpo · 02 - Mano', position: 2, gymkana: null },
        decks: [{ id: '9' }, { id: '4' }, { id: '2' }],
        notes: [{ guid: 'a', index: { kind: 'occlusion', thumb } }],
      },
    });
    expect(report).toMatchObject({ changedCards: ['a'], unchangedCards: ['b'] });
    expect(lines.at(-1)).toContain('pregunta si una tarjeta es la misma de antes');
  });

  it('orders the notes as the database does, by code, whatever the order of the package', async () => {
    const { target, sent } = site();
    const uncoded = { ...note('0', '2'), code: null };
    const ankiNotes = [note('c', '2'), uncoded, note('a', '2'), note('b', '2')];
    await target.save({ ...withDecks, ankiNotes }, new Map());
    const { document } = sent.find((s) => s.id === 'deck:2')!.piece;
    expect(document).toMatchObject({
      notes: [{ guid: 'a' }, { guid: 'b' }, { guid: 'c' }, { guid: '0' }],
    });
  });

  it('only adds to what they share when it is limited to some assessments', async () => {
    const { target, sent } = site();
    await target.save(withDecks, new Map(), { notes: true, decks: true, assessments: ['x'] });
    expect(sent.find((s) => s.id === 'card_design:shared')!.piece).toMatchObject({ partial: true });
  });

  it('makes the thumbnail the site misses from its image', async () => {
    const stored: string[] = [];
    let asked = 0;
    const target = new PieceTarget({
      by: 'prueba',
      log: () => undefined,
      thumbnail: async (whole) => Buffer.from(`mini ${whole.toString()}`),
      store: {
        has: async () => false,
        put: async (key, body) => void stored.push(`${key}: ${body.toString()}`),
      },
      send: async (id) =>
        id === 'deck:2' && asked++ === 0
          ? { status: 422, body: { error: 'images_missing' } }
          : { status: 200, body: added(id) },
    });
    const report = await target.save(withDecks, new Map([[IMAGE, image(IMAGE)]]));
    const thumb = IMAGE.replace('cards/', 'cards/thumb/');
    expect(stored.sort()).toEqual([`${IMAGE}: ${IMAGE}`, `${thumb}: mini ${IMAGE}`].sort());
    expect(report).toMatchObject({ mediaUploaded: 1, thumbsUploaded: 1 });
  });

  it('makes it smaller by itself', async () => {
    const wide = { create: { width: 900, height: 90, channels: 3, background: 'white' } } as const;
    const whole = await sharp(wide).webp().toBuffer();
    const stored = new Map<string, Buffer>();
    const target = new PieceTarget({
      by: 'prueba',
      log: () => undefined,
      store: { has: async () => false, put: async (key, body) => void stored.set(key, body) },
      send: async (id) =>
        id === 'deck:2' && stored.size === 0
          ? { status: 422, body: { error: 'images_missing' } }
          : { status: 200, body: added(id) },
    });
    await target.save(withDecks, new Map([[IMAGE, { ...image(IMAGE), read: async () => whole }]]));
    const thumb = await sharp(stored.get(IMAGE.replace('cards/', 'cards/thumb/'))).metadata();
    expect(thumb.width).toBeLessThan(900);
  });
});

describe('from the environment', () => {
  const ENV = {
    QV_AWS_SITE: 'https://sitio.test/',
    QV_IMPORT_KEY: 'clave',
    AWS_REGION: 'sa-west-1',
    QV_MEDIA_BUCKET: 'fotos',
  };
  const one = { ...bundle, courses: bundle.courses.slice(0, 1), notes: [], quizzes: [] };

  it('names what is missing', () => {
    expect(() => piecesConfigFromEnv({ AWS_REGION: 'x' })).toThrow(
      'Faltan variables de entorno: QV_AWS_SITE, QV_IMPORT_KEY, QV_MEDIA_BUCKET',
    );
  });

  it('asks the site’s API with its key, and staging’s login when there is one', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const fetched = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json(added('course:fisica')));
    await PieceTarget.fromConfig(piecesConfigFromEnv(ENV)).save(one, media);
    const [url, request] = fetched.mock.calls[0]!;
    expect(url).toBe('https://sitio.test/api/import/items/course%3Afisica/versions');
    expect(request!.headers).toEqual({
      'Content-Type': 'application/json',
      'X-QV-Import-Key': 'clave',
    });
    const staging = { ...ENV, QV_STAGING_LOGIN: 'Basic x', QV_IMPORT_BY: 'yo' };
    await PieceTarget.fromConfig(piecesConfigFromEnv(staging)).save(one, media);
    expect(fetched.mock.calls[1]![1]!.headers).toMatchObject({ 'X-Qv-Login': 'Basic x' });
  });

  it('says the status of an answer that is not JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<html>', { status: 502 }));
    const saving = PieceTarget.fromConfig(piecesConfigFromEnv(ENV)).save(one, media);
    await expect(saving).rejects.toThrow('respondió 502');
  });
});
