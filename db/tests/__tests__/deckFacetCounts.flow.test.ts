// anki_deck_tree() gives each deck its figures by region and source too (a gymkana's cards have them), and anki_deck()
// and anki_deck_detail() give them with each card that has one: the gymkana's Anki mode counts only what is chosen.
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { applyMigration, createDatabase } from '../pglite';
import { queriesOn } from '../helpers/queries';

const ROOT = '1000000000000000011';
const GYM = '1000000000000000012';
const PART = '1000000000000000013';
const OTHER = '1000000000000000014';

let db: PGlite;

const { asService } = queriesOn(() => db);

interface Facet {
  region: string | null;
  source: string | null;
  cards: number[];
  exclusiveNotesByMask: number[];
  closedNotesByMask: number[];
}

const tree = async () =>
  (
    await asService((tx) =>
      tx.query<{ id: string; priority_card_count: number[]; facets: Facet[] | null }>(
        'select id, priority_card_count, facets from public.anki_deck_tree()',
      ),
    )
  ).rows;

const zeros = [0, 0, 0, 0, 0, 0, 0];
const mask = (at: number, n = 1) => zeros.map((z, i) => (i === at - 1 ? n : z));

// The tree as the migration left it, read before the cards get a region and source.
let importedBefore: Awaited<ReturnType<typeof tree>>;

beforeAll(async () => {
  db = await createDatabase('content', [], '20261212000300_card_facets.sql');
  await db.exec(`
    insert into anki_presets (name, config) values ('Default', '{}');
    insert into anki_decks (id, name, parent, preset) values
      ('${ROOT}', 'Raíz', null, 'Default'),
      ('${GYM}', 'Raíz::Gymkana', '${ROOT}', 'Default'),
      ('${PART}', 'Raíz::Gymkana::Parte', '${GYM}', 'Default'),
      ('${OTHER}', 'Raíz::Otro', '${ROOT}', 'Default');
    insert into anki_note_types (id, name, kind, fields, templates, css)
      values ('1', 'Cloze', 'cloze', '["Texto"]', '[]', '');
    insert into anki_notes (guid, note_type_id, fields, hash) values
      ('brazo-a', '1', '{}', 'a'), ('brazo-b', '1', '{}', 'b'), ('mano', '1', '{}', 'c'),
      ('sin-fuente', '1', '{}', 'd'), ('partida', '1', '{}', 'e'), ('otra', '1', '{}', 'f');
    insert into anki_cards (note_guid, ord, deck_id, front_html, back_html, priority) values
      ('brazo-a', 0, '${GYM}', '', '', 1), ('brazo-a', 1, '${GYM}', '', '', 2),
      ('brazo-b', 0, '${GYM}', '', '', 1),
      ('mano', 0, '${GYM}', '', '', 3),
      ('sin-fuente', 0, '${GYM}', '', '', null),
      ('partida', 0, '${GYM}', '', '', 2), ('partida', 1, '${PART}', '', '', 2),
      ('otra', 0, '${OTHER}', '', '', 1);
  `);
  await applyMigration(db, 'content', '20261212000300_card_facets.sql');
  importedBefore = await tree();
  await db.exec(`
    update anki_cards set region = 'brazo', source = 'Libro' where note_guid in ('brazo-a', 'brazo-b', 'partida');
    update anki_cards set region = 'mano', source = 'Libro' where note_guid = 'mano';
    update anki_cards set region = 'mano' where note_guid = 'sin-fuente';
  `);
});

// The note one test saves would change every count of the others.
beforeEach(async () => {
  await db.query(`delete from anki_notes where guid = 'nueva'`);
});

afterAll(async () => {
  await db.close();
});

describe('anki_deck_tree by region and source', () => {
  it('a content imported before them has none', () => {
    expect(importedBefore.every((r) => r.facets === null)).toBe(true);
  });

  it('counts each region and source: the subtree’s cards by priority and the deck’s notes by mask', async () => {
    const rows = await tree();
    const of = (id: string) => rows.find((r) => r.id === id)!;
    expect(of(OTHER).facets).toBeNull();
    // The whole deck's figures do not change.
    expect(of(GYM).priority_card_count).toEqual([3, 3, 1]);
    expect(of(GYM).facets).toEqual([
      {
        region: 'brazo',
        source: 'Libro',
        cards: [2, 3, 0],
        // brazo-a has p1 and p2 (mask 3), brazo-b p1 (1); the split one (2) is closed, not exclusive.
        exclusiveNotesByMask: [1, 0, 1, 0, 0, 0, 0],
        closedNotesByMask: [1, 1, 1, 0, 0, 0, 0],
      },
      {
        region: 'mano',
        source: null,
        cards: [1, 0, 0],
        exclusiveNotesByMask: mask(1),
        closedNotesByMask: mask(1),
      },
      {
        region: 'mano',
        source: 'Libro',
        cards: [0, 0, 1],
        exclusiveNotesByMask: mask(4),
        closedNotesByMask: mask(4),
      },
    ]);
    expect(of(PART).facets).toEqual([
      {
        region: 'brazo',
        source: 'Libro',
        cards: [0, 1, 0],
        exclusiveNotesByMask: zeros,
        closedNotesByMask: zeros,
      },
    ]);
    // Above, the cards of the whole subtree; no note is the root's own.
    expect(of(ROOT).facets?.find((f) => f.region === 'brazo')).toMatchObject({
      cards: [2, 3, 0],
      exclusiveNotesByMask: zeros,
    });
  });

  it('gives each card its region and source, and none to a card without them', async () => {
    const deck = await asService((tx) =>
      tx.query<{ d: { cards: Record<string, unknown>[] } }>(
        `select public.anki_deck_detail('${GYM}') as d`,
      ),
    );
    const cards = deck.rows[0]!.d.cards;
    expect(cards.find((c) => c.noteGuid === 'mano')).toMatchObject({
      region: 'mano',
      source: 'Libro',
    });
    expect(cards.find((c) => c.noteGuid === 'sin-fuente')).toMatchObject({
      region: 'mano',
      source: null,
    });
    const other = await asService((tx) =>
      tx.query<{ d: { cards: Record<string, unknown>[] } }>(
        `select public.anki_deck('${OTHER}') as d`,
      ),
    );
    expect(other.rows[0]!.d.cards[0]).not.toHaveProperty('region');
  });

  it('save_anki_note() writes them, and leaves them null when the note has none', async () => {
    const note = (region: string | null) =>
      JSON.stringify({
        guid: 'nueva',
        noteTypeId: '1',
        fields: {},
        tags: [],
        hash: region ?? 'none',
        cards: [
          {
            ord: 0,
            deckId: GYM,
            frontHtml: '',
            backHtml: '',
            priority: 1,
            region,
            source: region ? 'Libro' : null,
          },
        ],
      });
    const read = async () =>
      (
        await asService((tx) =>
          tx.query<{ region: string | null; source: string | null }>(
            `select region, source from anki_cards where note_guid = 'nueva'`,
          ),
        )
      ).rows[0];
    await asService((tx) => tx.query('select public.save_anki_note($1)', [note('codo')]));
    expect(await read()).toEqual({ region: 'codo', source: 'Libro' });
    await asService((tx) => tx.query('select public.save_anki_note($1)', [note(null)]));
    expect(await read()).toEqual({ region: null, source: null });
  });

  it('the draft has the same', async () => {
    await asService((tx) => tx.query('select public.reset_draft()'));
    const r = await asService((tx) =>
      tx.query<{ f: Facet[] }>(
        `select facets as f from draft.anki_deck_tree() where id = '${GYM}'`,
      ),
    );
    expect(r.rows[0]?.f.map((f) => f.region)).toEqual(['brazo', 'mano', 'mano']);
  });

  it('only the Worker reads it', async () => {
    const r = await db.query<{ signed_in: boolean; service: boolean }>(
      `select has_function_privilege('authenticated', 'public.anki_deck_tree()', 'execute') as signed_in,
              has_function_privilege('service_role', 'public.anki_deck_tree()', 'execute') as service`,
    );
    expect(r.rows[0]).toEqual({ signed_in: false, service: true });
  });
});
