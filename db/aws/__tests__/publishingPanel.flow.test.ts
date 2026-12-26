// What «Publicaciones» reads: what waits, the history with its filters and pages, a piece with its versions, what changes
// in one of them and the story of a card or a question.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, expect, it } from 'vitest';
import { BC, article, catalog, quiz } from '../../tests/helpers/importFixtures';
import { closeAfterEachTest, createDatabase } from '../../tests/pglite';
import { deckOf, noteOf } from '../../tests/helpers/deckFixtures';
import { applyAws } from '../testing';

closeAfterEachTest();
let db: PGlite;

const NOTE = 'note:AP-BC-1';
const QUIZ = 'quiz:practica';

async function call<T>(name: string, ...args: unknown[]): Promise<T> {
  const { rows } = await db.query<{ v: T }>(
    `select publishing.${name}(${args.map((_, i) => `$${String(i + 1)}`).join(', ')}) as v`,
    args.map((a) => (typeof a === 'object' && a ? JSON.stringify(a) : a)),
  );
  return rows[0]!.v;
}
const add = (kind: string, document: { hash?: string; id: string } & object) =>
  call('add_version', {
    kind,
    document,
    hash: document.hash,
    media: [],
    schemaVersion: 1,
    by: 'a',
  });
const publish = (id: string, from: number | null, to: number | null, why?: string) =>
  call<number>('publish', [{ id, from, to }], 'dueño', why ?? null);
const text = (body: string) => article('AP-BC-1', BC, body, 1);
const DECK = `deck:${deckOf([]).id}`;

interface Page {
  events: { action: string; item: string; version: number }[];
  next: string | null;
}
const history = (p: object) => call<Page>('history', p);
const said = (page: Page) => page.events.map((e) => `${e.action} ${e.item} ${String(e.version)}`);

beforeEach(async () => {
  db = await createDatabase('content');
  await applyAws(db, 'content');
  await db.exec('set role service_role');
  const course = { ...catalog.courses[1]!, semesterName: '2° Semestre' };
  await add('course', { ...course, ...{ assessments: [catalog.assessments[1]!] } });
  await publish('course:biologia-celular', null, 1);
});

it('shows what waits: the newest version, unless the site already says the same', async () => {
  await add('note', text('uno'));
  expect(await call('waiting')).toMatchObject([
    { id: NOTE, version: 1, live: null, status: 'ready', title: 'Clase 1', questions: [] },
  ]);
  await publish(NOTE, null, 1);
  expect(await call('waiting')).toEqual([]);
  await add('note', text('dos'));
  await add('note', text('tres'));
  expect(await call('waiting')).toMatchObject([{ id: NOTE, version: 3, live: 1 }]);
  await add('note', text('uno'));
  expect(await call('waiting')).toEqual([]);
  await publish(NOTE, 1, null, 'un reclamo');
  await add('note', text('cuatro'));
  expect(await call('waiting')).toMatchObject([{ version: 5, withdrawnReason: 'un reclamo' }]);
});

it('shows the two notes it asks about', async () => {
  await add('deck', deckOf([noteOf('a', { 0: 'uno' }, { code: 'T-1', front: 'Igual' })]));
  await add('deck', deckOf([noteOf('z', { 0: 'dos' }, { code: 'T-2', front: 'Igual' })]));
  expect(await call('waiting')).toMatchObject([
    {
      id: DECK,
      status: 'needs_answer',
      questions: [
        {
          key: 'z',
          before: { code: 'T-1', back: '<p>uno</p>' },
          after: { code: 'T-2', back: '<p>dos</p>' },
        },
      ],
    },
  ]);
});

it('tells all that happened, the newest first, by kind, course, date and words', async () => {
  await add('note', text('uno'));
  await publish(NOTE, null, 1);
  await add('note', text('dos'));
  await publish(NOTE, 1, 2);
  await publish(NOTE, 2, 1, 'mejor antes');
  await add('quiz', quiz('practica', BC, ['¿Uno?']));
  const all = said(await history({}));
  expect(all).toHaveLength(8);
  expect(all.slice(0, 3)).toEqual([`upload ${QUIZ} 1`, `restore ${NOTE} 1`, `publish ${NOTE} 2`]);
  expect((await history({ kind: 'note' })).events).toHaveLength(5);
  expect((await history({ course: 'otro' })).events).toEqual([]);
  expect(said(await history({ q: 'PRÁCTICA' }))).toEqual([`upload ${QUIZ} 1`]);
  expect((await history({ q: 'ap-bc' })).events).toHaveLength(5);
  expect((await history({ until: '2020-01-01' })).events).toEqual([]);
  expect((await history({ from: '2020-01-01' })).events).toHaveLength(8);
});

it('gives the history by pages of fifty, without repeating or skipping any', async () => {
  for (let i = 0; i < 60; i++) await add('note', text(String(i)));
  const first = await history({});
  const second = await history({ before: first.next });
  expect([first.events.length, second.events.length, second.next]).toEqual([50, 12, null]);
  expect(new Set([...said(first), ...said(second)]).size).toBe(62);
});

it('shows a piece with its versions and when each was on the site', async () => {
  await add('note', text('uno'));
  await publish(NOTE, null, 1);
  await add('note', text('dos'));
  expect(await call('item', NOTE)).toMatchObject({
    live: 1,
    versions: [
      { version: 2, base: 1, published: [] },
      { version: 1, published: [{ action: 'publish', by: 'dueño' }] },
    ],
  });
  expect(await call('item', 'note:nada')).toBeNull();
});

interface Changes {
  changes: { key: string; change: string; before: unknown; after: unknown }[];
  next: number | null;
}

it('shows what changes, before and after, twenty at a time', async () => {
  await add('note', text('uno'));
  await publish(NOTE, null, 1);
  await add('note', text('dos'));
  expect(await call<Changes>('changes', NOTE, 2, null)).toMatchObject({
    changes: [
      { key: '@article', change: 'changed' },
      { key: '#', before: { text: 'uno' }, after: { text: 'dos' } },
    ],
    next: null,
  });
  const many = Array.from({ length: 25 }, (_, i) => noteOf(`n${String(i + 10)}`, { 0: 'x' }));
  await add('deck', deckOf(many));
  const first = await call<Changes>('changes', DECK, 1, null);
  const second = await call<Changes>('changes', DECK, 1, first.next);
  expect([first.changes.length, first.next, second.changes.length, second.next]).toEqual([
    20,
    20,
    6,
    null,
  ]);
  expect(second.changes.at(-1)).toMatchObject({
    key: 'n34:0',
    code: 'T-n34',
    change: 'added',
    before: null,
    after: { back: '<p>x</p>' },
  });
  expect(await call('changes', DECK, 1, 26)).toEqual({ changes: [], next: null });
});

it('says that a version changes nothing', async () => {
  await add('note', text('uno'));
  await publish(NOTE, null, 1);
  await add('note', text('dos'));
  await add('note', text('uno'));
  expect(await call('changes', NOTE, 3, null)).toEqual({ changes: [], next: null });
});

it('finds a card by its code or its text, with the versions where it changed', async () => {
  await add('deck', deckOf([noteOf('a', { 0: 'Fémur' }), noteOf('b', { 0: 'tibia' })]));
  await add(
    'deck',
    deckOf([noteOf('b', { 0: 'tibia' }, { place: 9 }), noteOf('a', { 0: 'Fémur' })]),
  );
  await add('deck', deckOf([noteOf('a', { 0: 'fémur derecho' }), noteOf('b', { 0: 'tibia' })]));
  const found = await call<{ key: string; history: { version: number; change: string }[] }[]>(
    'entries',
    DECK,
    'femur',
  );
  expect(found).toMatchObject([
    {
      key: 'a:0',
      code: 'T-a',
      text: 'Texto de a',
      history: [
        { version: 3, change: 'changed' },
        { version: 1, change: 'added' },
      ],
    },
  ]);
  expect(await call('entries', DECK, 't-b')).toMatchObject([
    { key: 'b:0', history: [{ version: 1, change: 'added' }] },
  ]);
  await add('quiz', quiz('practica', BC, ['¿Uno?', '¿Dos?']));
  expect(await call('entries', QUIZ, '¿dos')).toMatchObject([{ text: '¿Dos?' }]);
});
