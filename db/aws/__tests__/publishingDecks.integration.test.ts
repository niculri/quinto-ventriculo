// «Publicaciones» with decks: whose progress each card keeps when it changes number, guid or deck, what the students read, the
// card browser's index, the design that all the decks share and the curriculum.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { deckOf as deck, noteOf as note } from '../../tests/helpers/deckFixtures';
import type { DeckNote } from '../../tests/helpers/deckFixtures';
import { BC, catalog, leafOf, noteType } from '../../tests/helpers/importFixtures';
import { closeAfterEachTest, createDatabase } from '../../tests/pglite';
import { applyAws } from '../testing';

closeAfterEachTest();
let db: PGlite;

const LEAF = leafOf(BC);
const DECK = `deck:${LEAF}`;
const OTHER = '5000000000000000020';
const DESIGN = {
  id: 'shared',
  title: 'Diseño de las tarjetas',
  position: 0,
  noteTypes: [noteType],
  presets: [{ name: 'Default', config: { a: 1 } }],
};
const COURSE = {
  ...catalog.courses[1]!,
  semesterName: '2° Semestre',
  assessments: [catalog.assessments[1]!],
};

async function value<T>(sql: string, ...values: unknown[]): Promise<T> {
  const { rows } = await db.query<{ v: T }>(sql, values);
  return rows[0]?.v as T;
}
interface Added {
  version: number;
  created: boolean;
  status: string;
  summary: Record<string, unknown>;
}
const add = (kind: string, document: object, media: string[] = [], more = {}) =>
  value<Added>(
    'select publishing.add_version($1) as v',
    JSON.stringify({ kind, document, media, schemaVersion: 1, by: 'a', ...more }),
  );
type Move = [id: string, from: number | null, to: number | null];
const publish = (...moves: Move[]) =>
  value<number>(
    `select publishing.publish($1, 'a', 'motivo') as v`,
    JSON.stringify(moves.map(([id, from, to]) => ({ id, from, to }))),
  );
const start = async (...notes: DeckNote[]) => {
  await add('course', COURSE);
  await add('card_design', DESIGN);
  await add('deck', deck(notes));
  await publish(
    [DECK, null, 1],
    ['course:biologia-celular', null, 1],
    ['card_design:shared', null, 1],
  );
};
/** What each card asks on the site, by its key. */
const cards = () =>
  value<Record<string, string>>(
    `select jsonb_object_agg(note_guid || ':' || ord, substring(back_html from '<p>(.*)</p>')) as v from anki_cards`,
  );
const changes = async () =>
  (await value<{ changes: unknown[] }>('select anki_card_changes_since(0) as v')).changes;

/** With what the API's role may not touch. */
async function asOwner<T>(work: () => Promise<T>): Promise<T> {
  await db.exec('reset role');
  const result = await work();
  await db.exec('set role service_role');
  return result;
}
const indexRow = () =>
  asOwner(() =>
    value<{ hash: string; note_count: number; card_count: number } | undefined>(
      'select to_jsonb(i) as v from anki_browse_indexes i',
    ),
  );
const indexOf = async (hash: string) =>
  JSON.parse(
    (await value<string | null>('select publishing.card_index($1, $2) as v', BC, hash))!,
  ) as {
    noteTypes: { name: string }[];
    notes: unknown[];
  } | null;

beforeEach(async () => {
  db = await createDatabase('content');
  await applyAws(db, 'content');
  await db.exec('set role service_role');
});

describe('publishing a deck', () => {
  it('writes its cards, its containers and the browser’s index', async () => {
    await start(note('a', { 0: 'uno', 1: 'dos' }), note('b', { 0: 'tres' }));
    expect(await cards()).toEqual({ 'a:0': 'uno', 'a:1': 'dos', 'b:0': 'tres' });
    expect(await value('select count(*)::int as v from anki_decks')).toBe(5);
    const row = await indexRow();
    expect(row).toMatchObject({ note_count: 2, card_count: 3 });
    const index = (await indexOf(row!.hash))!;
    expect(index).toMatchObject({
      version: 1,
      assessmentId: BC,
      noteTypes: [{ id: noteType.id, templates: ['Cloze'] }],
      gymkanas: [],
    });
    expect(index.notes[0]).toEqual({
      guid: 'a',
      noteTypeId: noteType.id,
      tags: ['profe'],
      code: 'T-a',
      version: 1,
      createdAt: null,
      thumb: null,
      ...{ fields: ['x'], sortField: 'a', kind: 'cloze', topic: 'Tema', front: 'Texto de a' },
      ...{ back: '', labels: 0, origin: ['profe'] },
      cards: [
        { ord: 0, deckId: LEAF, position: 1 },
        { ord: 1, deckId: LEAF, position: 1 },
      ],
    });
    expect(await changes()).toEqual([]);
  });

  it('is not a new version when nothing changed, nor a change when only its place did', async () => {
    await start(note('a', { 0: 'uno' }));
    expect(await add('deck', deck([note('a', { 0: 'uno' })]))).toMatchObject({ created: false });
    expect(await add('deck', deck([note('a', { 0: 'uno' }, { place: 7 })]))).toMatchObject({
      created: true,
      summary: { added: 0, changed: 0, removed: 0 },
    });
  });

  it('keeps the index a page already knows, for a while', async () => {
    await start(note('a', { 0: 'uno' }));
    const hash = async () => (await indexRow())?.hash;
    const old = (await hash())!;
    await add('deck', deck([note('a', { 0: 'uno' }), note('b', { 0: 'dos' })]));
    await publish([DECK, 1, 2]);
    expect(await hash()).not.toBe(old);
    expect(await indexOf(old)).toMatchObject({ notes: [{ guid: 'a' }] });
    expect(await indexOf('0'.repeat(32))).toBeNull();
    await publish([DECK, 2, 1]);
    expect(await hash()).toBe(old);
    await publish([DECK, 1, null]);
    expect(await hash()).toBeUndefined();
    expect(await value('select count(*)::int as v from anki_decks')).toBe(0);
    expect(await value('select count(*)::int as v from anki_notes')).toBe(0);
  });

  it('says that the design is missing', async () => {
    await add('deck', deck([note('a', { 0: 'uno' })]));
    await add('course', COURSE);
    await expect(publish(['course:biologia-celular', null, 1], [DECK, null, 1])).rejects.toThrow(
      `needs_design: ${DECK}`,
    );
  });

  it('says that the course is missing', async () => {
    await add('deck', deck([note('a', { 0: 'uno' })]));
    await add('course', COURSE);
    await add('card_design', DESIGN);
    await publish(['card_design:shared', null, 1]);
    await expect(publish([DECK, null, 1])).rejects.toThrow(`needs_course: ${DECK}`);
    await publish(['course:biologia-celular', null, 1], [DECK, null, 1]);
    await expect(publish(['card_design:shared', 1, null])).rejects.toThrow('has_material');
    await expect(publish(['course:biologia-celular', 1, null])).rejects.toThrow('has_material');
    await publish(['course:biologia-celular', 1, null], [DECK, 1, null]);
    expect(await value('select count(*)::int as v from courses')).toBe(0);
  });
});

describe('the progress of each card', () => {
  it('stays when a hole is reworded, and the summary says it changed', async () => {
    await start(note('a', { 0: 'uno', 1: 'dos' }));
    const added = await add('deck', deck([note('a', { 0: 'uno', 1: 'dos bis' })]));
    expect(added).toMatchObject({ status: 'ready', summary: { changed: 2, added: 0, removed: 0 } });
    await publish([DECK, 1, 2]);
    expect(await cards()).toEqual({ 'a:0': 'uno', 'a:1': 'dos bis' });
    expect(await changes()).toEqual([]);
  });

  it('follows what is asked when the numbers change', async () => {
    await start(note('a', { 0: 'uno', 1: 'dos' }));
    await add('deck', deck([note('a', { 0: 'cero', 1: 'uno', 2: 'dos' })]));
    await publish([DECK, 1, 2]);
    expect(await cards()).toEqual({ 'a:0': 'uno', 'a:1': 'dos', 'a:3': 'cero' });
    expect(await changes()).toEqual([]);

    // The next upload does not number them again, and an older version gives the same cards back.
    await add('deck', deck([note('a', { 0: 'cero', 1: 'uno', 2: 'dos' }), note('b', { 0: 'b' })]));
    await publish([DECK, 2, 3]);
    expect(await cards()).toEqual({ 'a:0': 'uno', 'a:1': 'dos', 'a:3': 'cero', 'b:0': 'b' });
    await publish([DECK, 3, 1]);
    expect(await cards()).toEqual({ 'a:0': 'uno', 'a:1': 'dos' });
  });

  it('follows two that change places', async () => {
    await start(note('a', { 0: 'uno', 1: 'dos' }));
    await add('deck', deck([note('a', { 0: 'dos', 1: 'uno' })]));
    await publish([DECK, 1, 2]);
    expect(await cards()).toEqual({ 'a:0': 'uno', 'a:1': 'dos' });
  });

  it('does not give the number of a card that left to another', async () => {
    await start(note('a', { 0: 'uno', 1: 'dos' }));
    await add('deck', deck([note('a', { 0: 'dos' })]));
    await publish([DECK, 1, 2]);
    expect(await cards()).toEqual({ 'a:1': 'dos' });
    await add('deck', deck([note('a', { 0: 'dos', 1: 'tres' })]));
    await publish([DECK, 2, 3]);
    expect(await cards()).toEqual({ 'a:1': 'dos', 'a:2': 'tres' });
  });

  it('passes to the same note with another guid, and comes back', async () => {
    await start(note('a', { 0: 'uno', 1: 'dos' }, { code: 'T-1' }));
    const added = await add('deck', deck([note('z', { 0: 'uno', 1: 'dos' }, { code: 'T-1' })]));
    expect(added).toMatchObject({ status: 'ready', summary: { added: 0, removed: 0 } });
    await publish([DECK, 1, 2]);
    expect(await changes()).toEqual([
      { noteGuid: 'a', ord: 0, deckId: null, to: { noteGuid: 'z', ord: 0, deckId: LEAF } },
      { noteGuid: 'a', ord: 1, deckId: null, to: { noteGuid: 'z', ord: 1, deckId: LEAF } },
    ]);
    await publish([DECK, 2, 1]);
    expect(await changes()).toEqual(
      expect.arrayContaining([
        { noteGuid: 'a', ord: 0, deckId: LEAF },
        { noteGuid: 'z', ord: 0, deckId: null, to: { noteGuid: 'a', ord: 0, deckId: LEAF } },
      ]),
    );
  });

  it('asks when a note only looks the same, once', async () => {
    const before = note('a', { 0: 'uno' }, { code: 'T-1', front: 'La misma' });
    const after = note('z', { 0: 'uno' }, { code: 'T-2', front: 'La misma' });
    await start(before);
    expect(await add('deck', deck([after]))).toMatchObject({ status: 'needs_answer' });
    await expect(publish([DECK, 1, 2])).rejects.toThrow('not_ready');
    const answer = (guid: string) =>
      value('select publishing.answer($1, 2, $2, $3) as v', DECK, guid, 'same');
    await expect(answer('otra')).rejects.toThrow('changed_since');
    expect(await answer('z')).toBe('ready');
    await publish([DECK, 1, 2]);
    expect(await changes()).toEqual([
      { noteGuid: 'a', ord: 0, deckId: null, to: { noteGuid: 'z', ord: 0, deckId: LEAF } },
    ]);
  });

  it('starts again in a card that is said to be another', async () => {
    await start(note('a', { 0: 'uno' }, { code: 'T-1', front: 'La misma' }));
    await add('deck', deck([note('z', { 0: 'uno' }, { code: 'T-2', front: 'La misma' })]));
    await value(`select publishing.answer($1, 2, 'z', 'other') as v`, DECK);
    await publish([DECK, 1, 2]);
    expect(await changes()).toEqual([{ noteGuid: 'a', ord: 0, deckId: null }]);
  });

  it('goes with the card to another deck, when the two are published together', async () => {
    await start(note('a', { 0: 'uno', 1: 'dos' }), note('b', { 0: 'tres' }));
    const moved = note('a', { 0: 'dos', 1: 'uno' }, { deckId: OTHER });
    await add('deck', deck([moved], OTHER));
    await add('deck', deck([note('b', { 0: 'tres' })]));
    const other = `deck:${OTHER}`;
    await expect(publish([other, null, 1])).rejects.toThrow(`goes_with: ${DECK}`);
    await publish([other, null, 1], [DECK, 1, 2]);
    expect(await cards()).toEqual({ 'a:0': 'uno', 'a:1': 'dos', 'b:0': 'tres' });
    expect(await changes()).toEqual(
      expect.arrayContaining([{ noteGuid: 'a', ord: 0, deckId: OTHER }]),
    );
    await expect(publish([DECK, 2, 1])).rejects.toThrow(`goes_with: ${other}`);
    await add('deck', deck([note('b', { 0: 'tres' }, { deckId: OTHER })], OTHER));
    await expect(publish([other, 1, 2], [DECK, 2, 1])).rejects.toThrow('goes_with');
  });
});

describe('the design and the curriculum', () => {
  it('changes for every deck without publishing them again, and drops what none uses', async () => {
    await start(note('a', { 0: 'uno' }));
    const spare = { ...noteType, id: '2', name: 'Otro' };
    const next = { ...DESIGN, noteTypes: [{ ...noteType, name: 'Nuevo', css: 'p{}' }, spare] };
    expect(await add('card_design', next)).toMatchObject({ summary: { added: 1, changed: 1 } });
    await publish(['card_design:shared', 1, 2]);
    expect(await value(`select jsonb_object_agg(id, css) as v from anki_note_types`)).toEqual({
      [noteType.id]: 'p{}',
      2: '',
    });
    expect((await indexOf((await indexRow())!.hash))!.noteTypes).toMatchObject([{ name: 'Nuevo' }]);
    // An upload that does not name one keeps it; one limited to some decks changes none.
    expect(await add('card_design', DESIGN)).toMatchObject({
      version: 3,
      summary: { changed: 1, removed: 0 },
    });
    const partial = { ...next, noteTypes: [{ ...noteType, name: 'Viejo' }] };
    expect(await add('card_design', partial, [], { partial: true })).toMatchObject({
      version: 3,
      created: false,
    });
    await publish(['card_design:shared', 2, 1]);
    expect(await value('select count(*)::int as v from anki_note_types')).toBe(1);
  });

  it('writes the curriculum, goes back and takes it off', async () => {
    const malla = (name: string) => ({
      id: 'malla',
      title: 'La malla',
      position: 0,
      curriculum: { source: 'S', cycles: [], courses: [{ id: 'uno', name }] },
    });
    const read = () => asOwner(() => value('select document as v from curriculum'));
    await add('curriculum', malla('Uno'));
    expect(await add('curriculum', malla('Dos'))).toMatchObject({ version: 2 });
    await publish(['curriculum:malla', null, 1]);
    expect(await read()).toEqual(malla('Uno').curriculum);
    await publish(['curriculum:malla', 1, 2]);
    expect(await read()).toEqual(malla('Dos').curriculum);
    await publish(['curriculum:malla', 2, null]);
    expect(await read()).toBeUndefined();
  });
});

describe('adopting the decks of the site', () => {
  it('needs what the browser’s files say, and then is what an upload would bring', async () => {
    await start(note('a', { 0: 'uno', 1: 'dos' }), note('b', { 0: 'tres' }));
    const { index } = note('a', { 0: 'uno' });
    await asOwner(() => db.exec('truncate publishing.items, publishing.publications cascade'));
    await expect(value(`select publishing.adopt('a') as v`)).rejects.toThrow('no_site_index');
    const files = [
      { key: '@note a', body: index },
      { key: '@note b', body: note('b', {}).index },
    ];
    await asOwner(() => value('select publishing.save_site_index($1) as v', JSON.stringify(files)));
    expect(await value(`select publishing.adopt('a') as v`)).toBe(3);
    expect(await value(`select array_agg(id order by id) as v from publishing.items`)).toEqual([
      'card_design:shared',
      'course:biologia-celular',
      DECK,
    ]);
    const same = deck([note('a', { 0: 'uno', 1: 'dos' }), note('b', { 0: 'tres' })]);
    expect(await add('deck', { ...same, title: '01 - Tema' })).toMatchObject({ created: false });
    expect(await add('card_design', DESIGN)).toMatchObject({ created: false });
  });
});
