// A deck from the importer to the student and to what the panel shows of it, over the database of AWS.
import { beforeAll, expect, it } from 'vitest';
import { PieceTarget, buildCardIndexes } from '@qv/importer';
import { CardIndex, cardIndexKey } from '@qv/schema';
import type { Catalog, ContentBundle } from '@qv/schema';
import type { DeckDetail } from '@qv/schema/anki';
import { IMPORT_KEY_HEADER, PieceHistory, WaitingPieces, apiPaths } from '@qv/schema/http';
import { PIECES, PIECES_ADMIN, PIECES_KEY, piecesApp } from '../../../test/pieces';

const ANA = 'ana@ug.uchile.cl';
const A = 'fisica/certamen-1';
const IMAGE = 'cards/0123456789abcdef0123456789abcdef.webp';
const SIGNED = /src=\\?"\/api\/media\/cards\/0123456789abcdef0123456789abcdef\.webp\?e=/;

const card = (guid: string, back: string, asks = `¿${guid}?`, version = 1) => ({
  guid,
  ...{ noteTypeId: '1', tags: ['profe'], code: `T-${guid}`, version, createdAt: null },
  fields: { Frente: asks, Reverso: back },
  cards: [
    {
      ...{ ord: 0, deckId: '20', sortField: asks },
      frontHtml: `<p>${asks}</p>`,
      backHtml: `<p>${back}<img data-media="${IMAGE}"></p>`,
    },
  ],
  ...{ hash: guid, updatedAt: '2026-10-31T12:00:00.000Z', media: [IMAGE] },
});
const deck = (id: string, name: string, parentId: string | null) => ({
  ...{ id, name, parentId, description: '', semester: 2, preset: 'Default', position: 0 },
  ...{ courseId: 'fisica', assessmentId: A },
});
const bundle = (notes: ReturnType<typeof card>[]): ContentBundle => ({
  ...PIECES,
  notes: [],
  ankiNoteTypes: [
    {
      ...{ id: '1', name: 'Básica', kind: 'normal', occlusion: false, css: '', sortField: 0 },
      fields: ['Frente', 'Reverso'],
      templates: [{ name: 'Directa', qfmt: '{{Frente}}', afmt: '{{Reverso}}' }],
    },
  ],
  ankiPresets: [{ name: 'Default', config: {} }],
  ankiDecks: [deck('10', 'R::S::F::C1', null), deck('20', 'R::S::F::C1::01 - Agua', '10')],
  ankiNotes: notes,
});

async function site() {
  const { app, call } = await piecesApp([IMAGE]);
  const target = new PieceTarget({
    by: 'importador',
    log: () => undefined,
    store: { has: async () => true, put: async () => undefined },
    async send(id, body) {
      const headers = { [IMPORT_KEY_HEADER]: PIECES_KEY };
      const request = { method: 'POST', headers, body: JSON.stringify(body) };
      const r = await app.request(apiPaths.addVersion(id), request);
      return { status: r.status, body: await r.json() };
    },
  });
  const json = async <T>(path: string, email = PIECES_ADMIN, body?: unknown) =>
    (await call(path, email, body)).json<T>();
  const waiting = async () => WaitingPieces.parse(await json(apiPaths.waitingPieces())).pieces;
  const publishAll = async (more: object = {}) => {
    const items = (await waiting()).map((p) => ({ id: p.id, from: p.live, to: p.version }));
    return json(apiPaths.publish(), PIECES_ADMIN, { items, ...more });
  };
  return { app, call, json, target, waiting, publishAll };
}

// The first database takes the time of every migration.
beforeAll(async () => {
  await piecesApp();
});

it('gives the student the cards, and the same index the importer would write', async () => {
  const { call, json, target, waiting, publishAll } = await site();
  const material = bundle([card('b', 'dos'), card('a', 'uno')]);
  await target.save(material, new Map());
  expect((await waiting()).map((p) => p.id)).toEqual([
    'card_design:shared',
    'course:fisica',
    'deck:20',
  ]);
  const news = { title: 'Mazo de agua', body: 'Con dos tarjetas.' };
  expect(await publishAll({ news })).toEqual({ publication: 1 });
  expect(await waiting()).toEqual([]);

  const catalog = await json<Catalog>(apiPaths.catalog(), ANA);
  const { hash, noteCount } = catalog.semesters[0]!.courses[0]!.assessments[0]!.cardIndex!;
  expect(noteCount).toBe(2);
  const [expected] = buildCardIndexes({
    noteTypes: material.ankiNoteTypes,
    decks: material.ankiDecks,
    notes: material.ankiNotes,
  });
  for (let i = 0; i < 2; i++) {
    const index = await call(apiPaths.cardIndex(A, hash), ANA);
    expect(CardIndex.parse(await index.json())).toEqual({ ...expected, gymkanas: [] });
  }
  expect((await call(apiPaths.cardIndex(A, 'f'.repeat(32)), ANA)).status).toBe(404);
  expect(cardIndexKey(A, hash)).toContain(hash);
  expect(await json(apiPaths.card('a', 0), ANA)).toMatchObject({ ord: 0 });
});

it('shows the panel what changes, and asks if a card is the same one', async () => {
  const { call, json, target, waiting, publishAll } = await site();
  await target.save(bundle([card('a', 'uno')]), new Map());
  await publishAll();
  await target.save(bundle([card('z', 'uno', '¿a?')]), new Map());
  const deckPath = apiPaths.pieceChanges('deck:20', 2, null);
  expect(await (await call(deckPath, PIECES_ADMIN)).text()).toMatch(SIGNED);

  const answer = apiPaths.answerPiece('deck:20', 2);
  expect(await waiting()).toMatchObject([{ status: 'needs_answer', questions: [{ key: 'z' }] }]);
  const said = { key: 'z', answer: 'same' };
  expect(await json(answer, PIECES_ADMIN, said)).toEqual({ status: 'ready' });
  expect((await call(answer, PIECES_ADMIN, { key: 'z', answer: 'other' })).status).toBe(409);
  expect(await publishAll()).toEqual({ publication: 2 });
  expect(await json(apiPaths.piece('deck:20'))).toMatchObject({ live: 2, versions: [{}, {}] });
  expect(await json(apiPaths.pieceEntries('deck:20', 'T-z'))).toMatchObject({
    entries: [{ key: 'z:0' }],
  });
  const history = PieceHistory.parse(await json(apiPaths.pieceHistory({ kind: 'deck' })));
  expect(history.events.map((e) => e.action)).toEqual(['publish', 'upload', 'publish', 'upload']);
  expect(await json(apiPaths.pieceHistory({}))).toMatchObject({ next: null });
});

it.each([
  ['a kind there is not', '/api/admin/publications?kind=otro', 400],
  ['a search of one letter', apiPaths.pieceEntries('deck:20', 'a'), 400],
  ['a version that is not a number', '/api/admin/items/deck%3A20/versions/x/changes', 400],
  ['a page that is not a number', '/api/admin/items/deck%3A20/versions/1/changes?after=x', 400],
  ['a piece there is not', apiPaths.piece('deck:99'), 404],
])('says no to %s', async (_, path, status) => {
  const { call } = await site();
  expect((await call(path, PIECES_ADMIN)).status).toBe(status);
});

it('does not understand an answer that is neither', async () => {
  const { app, call } = await site();
  const path = apiPaths.answerPiece('deck:20', 1);
  const headers = { Authorization: `Bearer ${PIECES_ADMIN}` };
  const broken = await app.request(path, { method: 'POST', headers, body: '{' });
  expect(broken.status).toBe(400);
  expect((await call(path, PIECES_ADMIN, { key: 'a', answer: 'quizás' })).status).toBe(400);
  const pages = apiPaths.pieceChanges('deck:20', 1, 20);
  expect(await (await call(pages, PIECES_ADMIN)).json()).toEqual({ changes: [], next: null });
});

it('sets answerChangedAt only when a note version increases, and clears it when reverted', async () => {
  const { json, target, publishAll } = await site();
  const detail = async () => json<DeckDetail>(apiPaths.deck('20'), ANA);

  await target.save(bundle([card('a', 'uno', '¿a?', 1)]), new Map());
  await publishAll();
  expect((await detail()).cards[0]!.answerChangedAt).toBeUndefined();

  // Same version (formatting/typo fix): no answerChangedAt.
  await target.save(bundle([card('a', 'uno.', '¿a?', 1)]), new Map());
  await publishAll();
  expect((await detail()).cards[0]!.answerChangedAt).toBeUndefined();

  // Higher version (substantive correction): answerChangedAt is set.
  await target.save(bundle([card('a', 'corregido', '¿a?', 2)]), new Map());
  await publishAll();
  expect((await detail()).cards[0]!.answerChangedAt).toEqual(expect.any(String));

  // Reverting to version 1 clears answerChangedAt.
  await json(apiPaths.publish(), PIECES_ADMIN, {
    items: [{ id: 'deck:20', from: 3, to: 1 }],
  });
  expect((await detail()).cards[0]!.answerChangedAt).toBeUndefined();
});
