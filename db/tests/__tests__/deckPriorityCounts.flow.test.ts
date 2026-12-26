// anki_deck_tree() also gives each deck's cards by priority and its exclusive and closed notes by the priorities of
// their cards, which the home page and the pace need to count only the chosen priorities without the decks.
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { applyMigration, createDatabase } from '../pglite';
import { queriesOn } from '../helpers/queries';

const ROOT = '1000000000000000001';
const TOPIC = '1000000000000000002';
const CHILD = '1000000000000000003';
const OTHER = '1000000000000000004';
const MIGRATION = '20261212000200_deck_priority_counts.sql';

let db: PGlite;

const { asService } = queriesOn(() => db);

const prioritize = () =>
  db.exec(`
    update anki_cards set priority = 1 where note_guid = 'p1';
    update anki_cards set priority = 3 where note_guid = 'p3';
    update anki_cards set priority = 2 where note_guid = 'mixta' and ord = 0;
    update anki_cards set priority = 3 where note_guid = 'mixta' and ord = 1;
    update anki_cards set priority = 2 where note_guid = 'partida';
  `);

interface Row {
  id: string;
  card_count: number;
  priority_card_count: number[];
  exclusive_notes_by_mask: number[];
  closed_notes_by_mask: number[];
}

const tree = async () =>
  (
    await asService((tx) =>
      tx.query<Row>(
        `select id, card_count, priority_card_count, exclusive_notes_by_mask, closed_notes_by_mask
           from public.anki_deck_tree()`,
      ),
    )
  ).rows;

beforeAll(async () => {
  db = await createDatabase('content', [], MIGRATION);
  await db.exec(`
    insert into anki_presets (name, config) values ('Default', '{}');
    insert into anki_decks (id, name, parent, preset) values
      ('${ROOT}', 'Raíz', null, 'Default'),
      ('${TOPIC}', 'Raíz::Tema', '${ROOT}', 'Default'),
      ('${CHILD}', 'Raíz::Tema::Parte', '${TOPIC}', 'Default'),
      ('${OTHER}', 'Raíz::Otro', '${ROOT}', 'Default');
    insert into anki_note_types (id, name, kind, fields, templates, css)
      values ('1', 'Cloze', 'cloze', '["Texto"]', '[]', '');
    insert into anki_notes (guid, note_type_id, fields, hash) values
      ('p1', '1', '{}', 'a'), ('p3', '1', '{}', 'b'), ('mixta', '1', '{}', 'c'), ('partida', '1', '{}', 'd'),
      ('sin', '1', '{}', 'e');
    insert into anki_cards (note_guid, ord, deck_id, front_html, back_html) values
      ('p1', 0, '${TOPIC}', '', ''), ('p3', 0, '${TOPIC}', '', ''),
      ('mixta', 0, '${TOPIC}', '', ''), ('mixta', 1, '${TOPIC}', '', ''),
      ('partida', 0, '${TOPIC}', '', ''), ('partida', 1, '${CHILD}', '', ''),
      ('sin', 0, '${OTHER}', '', '');
  `);
  await applyMigration(db, 'content', MIGRATION);
});

// As the cards were imported: without a priority.
beforeEach(async () => {
  await db.exec('update anki_cards set priority = null');
});

afterAll(async () => {
  await db.close();
});

describe('anki_deck_tree by priority', () => {
  it('a content imported before priorities has none: every card and note counts as priority 1', async () => {
    const before = await tree();
    expect(before.find((r) => r.id === OTHER)).toMatchObject({
      priority_card_count: [1, 0, 0],
      exclusive_notes_by_mask: [1, 0, 0, 0, 0, 0, 0],
      closed_notes_by_mask: [1, 0, 0, 0, 0, 0, 0],
    });
  });

  it('counts the subtree’s cards by priority and the notes by the mask of their cards’ priorities', async () => {
    await prioritize();
    const rows = await tree();
    const of = (id: string) => rows.find((r) => r.id === id)!;
    expect(of(ROOT)).toMatchObject({ card_count: 7, priority_card_count: [2, 3, 2] });
    // In the topic: p1 (mask 1), p3 (mask 4) and the mixed note (2 and 3: mask 6) are exclusive; the split one (mask 2)
    // is closed but not exclusive.
    expect(of(TOPIC)).toMatchObject({
      card_count: 6,
      priority_card_count: [1, 3, 2],
      exclusive_notes_by_mask: [1, 0, 0, 1, 0, 1, 0],
      closed_notes_by_mask: [1, 1, 0, 1, 0, 1, 0],
    });
    // The split note is not closed in its child: its other card is above.
    expect(of(CHILD)).toMatchObject({
      priority_card_count: [0, 1, 0],
      exclusive_notes_by_mask: [0, 0, 0, 0, 0, 0, 0],
      closed_notes_by_mask: [0, 0, 0, 0, 0, 0, 0],
    });
    expect(of(OTHER).closed_notes_by_mask).toEqual([1, 0, 0, 0, 0, 0, 0]);
  });

  it('the draft has the same', async () => {
    await prioritize();
    await asService((tx) => tx.query('select public.reset_draft()'));
    const r = await asService((tx) =>
      tx.query<{ c: number[] }>(
        `select priority_card_count as c from draft.anki_deck_tree() where id = '${TOPIC}'`,
      ),
    );
    expect(r.rows[0]?.c).toEqual([1, 3, 2]);
  });

  it('only the Worker reads it', async () => {
    const r = await db.query<{ signed_in: boolean; service: boolean }>(
      `select has_function_privilege('authenticated', 'public.anki_deck_tree()', 'execute') as signed_in,
              has_function_privilege('service_role', 'public.anki_deck_tree()', 'execute') as service`,
    );
    expect(r.rows[0]).toEqual({ signed_in: false, service: true });
  });
});
