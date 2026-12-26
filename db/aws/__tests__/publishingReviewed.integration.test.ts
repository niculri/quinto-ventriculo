// What a review of «Publicaciones» found: questions nobody answered, uploads that are not out yet, decks that share what is
// above them, the order of the cards and what is told of a piece.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, it } from 'vitest';
import { deckOf, noteOf as note } from '../../tests/helpers/deckFixtures';
import type { DeckNote } from '../../tests/helpers/deckFixtures';
import { BC, catalog, leafOf, noteType } from '../../tests/helpers/importFixtures';
import { closeAfterEachTest, createDatabase } from '../../tests/pglite';
import { applyAws } from '../testing';

closeAfterEachTest();
let db: PGlite;

const DECK = `deck:${leafOf(BC)}`;
const LEAF_2 = '5000000000000000020';
const DECK_2 = `deck:${LEAF_2}`;
const MOVED = `${BC}-otro`;
const COURSE = {
  ...catalog.courses[1]!,
  semesterName: '2° Semestre',
  assessments: [catalog.assessments[1]!, { ...catalog.assessments[1]!, id: MOVED, position: 9 }],
};
const DESIGN = { id: 'shared', title: 'Diseño', position: 0, noteTypes: [noteType] };

async function call<T>(name: string, ...values: unknown[]): Promise<T> {
  const places = values.map((_, i) => `$${String(i + 1)}`).join(', ');
  const { rows } = await db.query<{ v: T }>(`select publishing.${name}(${places}) as v`, values);
  return rows[0]!.v;
}
const add = (kind: string, document: object) =>
  call<{ version: number; status: string; summary: object }>(
    'add_version',
    JSON.stringify({ kind, document, media: [], schemaVersion: 1, by: 'a' }),
  );
type Move = [id: string, from: number | null, to: number | null];
const batchOf = (moves: Move[]) =>
  JSON.stringify(moves.map(([id, from, to]) => ({ id, from, to })));
const publish = (...moves: Move[]) => call<number>('publish', batchOf(moves), 'a', 'motivo');
const tell = (...moves: Move[]) =>
  call<number>('publish_with_news', batchOf(moves), 'a', null, { title: 'Hay algo', body: '' });

async function asOwner<T>(sql: string): Promise<T[]> {
  await db.exec('reset role');
  const { rows } = await db.query<{ v: T }>(sql);
  await db.exec('set role service_role');
  return rows.map((r) => r.v);
}
const changes = async () => {
  const { rows } = await db.query<{ v: { changes: unknown[] } }>(
    'select anki_card_changes_since(0) as v',
  );
  return rows[0]!.v.changes;
};
const deck2 = (...notes: string[]) =>
  deckOf(
    notes.map((guid) => note(guid, { 0: guid }, { deckId: LEAF_2 })),
    LEAF_2,
  );
const movedTo = (assessmentId: string, doc: ReturnType<typeof deckOf>) => ({
  ...doc,
  assessmentId,
  decks: doc.decks.map((d) => (d.id === doc.id ? { ...d, assessmentId } : d)),
});
const start = async (...notes: DeckNote[]) => {
  await add('deck', deckOf(notes));
  await publish([DECK, null, 1]);
};

beforeEach(async () => {
  db = await createDatabase('content');
  await applyAws(db, 'content');
  await db.exec('set role service_role');
  await add('course', COURSE);
  await add('card_design', { ...DESIGN, presets: [{ name: 'Default', config: { a: 1 } }] });
  await publish(['course:biologia-celular', null, 1], ['card_design:shared', null, 1]);
});

const LIKE = { front: 'La misma' };
const PASSES = [
  { noteGuid: 'a', ord: 0, deckId: null, to: { noteGuid: 'z', ord: 0, deckId: leafOf(BC) } },
];

it('asks again in the next upload what nobody answered', async () => {
  await start(note('a', { 0: 'uno' }, LIKE), note('b', { 0: 'dos' }));
  const z = note('z', { 0: 'uno' }, LIKE);
  expect(await add('deck', deckOf([z, note('b', { 0: 'dos' })]))).toMatchObject({
    status: 'needs_answer',
  });
  expect(await add('deck', deckOf([z, note('b', { 0: 'tres' })]))).toMatchObject({
    status: 'needs_answer',
  });
  expect(await call('waiting')).toMatchObject([
    { version: 3, questions: [{ key: 'z', before: { code: 'T-a' }, after: { code: 'T-z' } }] },
  ]);
  expect(await call('answer', DECK, 3, 'z', 'same')).toBe('ready');
  // Known in the one after, with the note that already goes on in it.
  expect(await add('deck', deckOf([z, note('y', { 0: 'uno' }, LIKE)]))).toMatchObject({
    status: 'ready',
  });
  await publish([DECK, 1, 4]);
  expect(await changes()).toEqual(expect.arrayContaining(PASSES));
});

it('knows a note of the site by its code after an upload without it', async () => {
  await start(note('a', { 0: 'uno' }, { code: 'T-1' }), note('b', { 0: 'dos' }));
  await add('deck', deckOf([note('b', { 0: 'dos' })]));
  await add('deck', deckOf([note('z', { 0: 'uno' }, { code: 'T-1' }), note('b', { 0: 'dos' })]));
  await publish([DECK, 1, 3]);
  expect(await changes()).toEqual(PASSES);
});

it('knows it too when the deck was withdrawn', async () => {
  await start(note('a', { 0: 'uno' }, { code: 'T-1' }));
  await publish([DECK, 1, null]);
  await add('deck', deckOf([note('b', { 0: 'dos' })]));
  await add('deck', deckOf([note('z', { 0: 'uno' }, { code: 'T-1' })]));
  const [identity] = await asOwner<string>(
    `select identity as v from publishing.version_entries where version = 3 and key = 'z:0'`,
  );
  expect(identity).toBe('a:0');
});

it('waits when only the order of the cards is another', async () => {
  const cards = (a: number, b: number) =>
    deckOf([note('a', { 0: 'uno' }, { place: a }), note('b', { 0: 'dos' }, { place: b })]);
  await add('deck', cards(1, 2));
  await publish([DECK, null, 1]);
  await add('deck', cards(4, 9));
  expect(await call('waiting')).toEqual([]);
  await add('deck', cards(9, 4));
  expect(await call('waiting')).toMatchObject([
    { version: 3, summary: { whole: true, added: 0, changed: 0, removed: 0 } },
  ]);
});

it('moves a deck to another assessment when it goes out, not before', async () => {
  await start(note('a', { 0: 'uno' }));
  await add('deck', deck2('c'));
  await publish([DECK_2, null, 1]);
  const counts = async () =>
    Object.fromEntries(
      await asOwner<[string, number]>(
        'select jsonb_build_array(assessment_id, note_count) as v from public.anki_browse_indexes',
      ),
    );
  expect(await counts()).toEqual({ [BC]: 2 });
  await add('deck', movedTo(MOVED, deck2('c')));
  await add('deck', deckOf([note('a', { 0: 'otro' })]));
  await publish([DECK, 1, 2]);
  expect(await counts()).toEqual({ [BC]: 2 });
  await publish([DECK_2, 1, 2]);
  expect(await counts()).toEqual({ [BC]: 1, [MOVED]: 1 });
  await publish([DECK_2, 2, 1]);
  expect(await counts()).toEqual({ [BC]: 2 });
});

it('takes what two decks share from the newest one', async () => {
  const says = (doc: ReturnType<typeof deckOf>, description: string) => ({
    ...doc,
    decks: doc.decks.map((d, i) => (i === 0 ? { ...d, description } : d)),
  });
  const root = () =>
    asOwner<string>('select description as v from public.anki_decks where parent is null');
  await add('deck', says(deckOf([note('a', { 0: 'uno' })]), 'vieja'));
  await add('deck', says(deck2('c'), 'nueva'));
  await publish([DECK, null, 1], [DECK_2, null, 1]);
  expect(await root()).toEqual(['nueva']);
  await publish([DECK, 1, null]);
  await publish([DECK, null, 1]);
  expect(await root()).toEqual(['nueva']);
});

it('takes back what was going to be told of a piece that is withdrawn', async () => {
  const withdrawn = () =>
    asOwner<boolean>('select withdrawn_at is not null as v from public.announcements order by id');
  await add('deck', deckOf([note('a', { 0: 'uno' })]));
  await add('deck', deck2('c'));
  await tell([DECK, null, 1], [DECK_2, null, 1]);
  await publish([DECK, 1, null]);
  expect(await withdrawn()).toEqual([false]);
  // One that goes on to a newer version is still there.
  await add('deck', deck2('c', 'd'));
  await publish([DECK_2, 1, 2]);
  expect(await withdrawn()).toEqual([false]);
  await publish([DECK_2, 2, null]);
  expect(await withdrawn()).toEqual([true]);
});

it('keeps what each publication changed, by the days of Chile', async () => {
  await start(note('a', { 0: 'uno' }));
  await add('deck', deckOf([note('a', { 0: 'uno' }), note('b', { 0: 'dos' })]));
  await publish([DECK, 1, 2]);
  await publish([DECK, 2, 1]);
  const events = async (p: object) =>
    (await call<{ events: { action: string; summary: object | null }[] }>('history', p)).events;
  expect((await events({ kind: 'deck' })).slice(0, 2)).toMatchObject([
    { action: 'restore', summary: null },
    { action: 'publish', summary: { added: 1 } },
  ]);
  // Half past one in the morning in Greenwich is still the day before.
  await asOwner(
    `update publishing.item_versions set uploaded_at = '2026-11-11T01:30:00Z' returning 1 as v`,
  );
  expect(await events({ from: '2026-11-10', until: '2026-11-11' })).toHaveLength(4);
  expect(await events({ from: '2026-11-11', until: '2026-11-12' })).toEqual([]);
});
