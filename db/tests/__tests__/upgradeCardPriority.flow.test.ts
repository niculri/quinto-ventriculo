// The migration that keeps each card's priority and position, on a content database as production has it: what is
// published and a draft with changes not published survive it, and the decks list their cards by position.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { CloudTarget } from '@qv/importer';
import type { MediaStore } from '@qv/importer';
import {
  AN,
  BC,
  ankiNote,
  everything,
  leafOf,
  serviceRpc,
  withHash,
} from '../helpers/importFixtures';
import { saveParts } from '../helpers/content';
import { queriesOn } from '../helpers/queries';
import { applyMigration, closeAfterEachTest, createDatabase } from '../pglite';

const MIGRATION = '20261212000000_card_priority.sql';

closeAfterEachTest();

let db: PGlite;
const store: MediaStore = { has: async () => true, put: async () => {} };
const published = new CloudTarget({ db: serviceRpc(() => db, []), store });
const draft = new CloudTarget({ db: serviceRpc(() => db, [], 'draft'), store });

const q = async (sql: string) => (await db.query(sql)).rows;
const { service } = queriesOn(() => db);

interface Listed {
  noteGuid: string;
  priority?: number | null;
  position?: number | null;
}
const listed = async (deckId: string) =>
  (
    await service<{ d: { cards: Listed[] } }>('select public.anki_deck_detail($1) as d', [deckId])
  )[0]!.d.cards.map((c) => [c.noteGuid, c.priority, c.position]);

/** A note of the fixtures whose card carries a priority and a position. */
const placed = (guid: string, text: string, priority: number, position: number) => {
  const { hash: _h, updatedAt, ...note } = ankiNote(guid, BC, text);
  const cards = note.cards.map((c) => ({ ...c, priority, position }));
  return { ...withHash({ ...note, cards }), updatedAt };
};

beforeEach(async () => {
  db = await createDatabase('content', [], MIGRATION);
  await saveParts(published, everything());
  await service('select public.reset_draft()');
});

describe('the card priority migration on a database like production', () => {
  it('keeps a draft with changes not published, and both copies of anki_cards take the columns', async () => {
    const p = everything();
    p.ankiNotes[0] = ankiNote('bc-1', BC, 'uno, corregida');
    await saveParts(draft, p);
    const pending = await q('select * from public.draft_pending_changes()');
    expect(pending).not.toEqual([]);
    await applyMigration(db, 'content', MIGRATION);
    expect(await q('select * from public.draft_pending_changes()')).toEqual(pending);
    expect(
      await q(`select table_schema, column_name from information_schema.columns
                where table_name = 'anki_cards' and column_name in ('priority', 'position')
                order by 1, 2`),
    ).toEqual([
      { table_schema: 'draft', column_name: 'position' },
      { table_schema: 'draft', column_name: 'priority' },
      { table_schema: 'public', column_name: 'position' },
      { table_schema: 'public', column_name: 'priority' },
    ]);
  });

  it('the content imported before keeps the order of its codes, with no priority or position', async () => {
    await applyMigration(db, 'content', MIGRATION);
    expect(await listed(leafOf(BC))).toEqual([
      ['bc-1', null, null],
      ['bc-2', null, null],
      ['bc-3', null, null],
    ]);
  });

  it('saves each card’s priority and position, and lists the cards by position before the ones without', async () => {
    await applyMigration(db, 'content', MIGRATION);
    const p = everything();
    p.ankiNotes = [
      placed('bc-1', 'uno', 3, 300_000_000),
      ankiNote('bc-2', BC, 'dos'),
      placed('bc-3', 'tres', 1, 100_000_001),
      placed('bc-4', 'cuatro', 1, 100_000_000),
      ankiNote('an-1', AN, 'cuatro'),
    ];
    await saveParts(published, p);
    expect(await listed(leafOf(BC))).toEqual([
      ['bc-4', 1, 100_000_000],
      ['bc-3', 1, 100_000_001],
      ['bc-1', 3, 300_000_000],
      ['bc-2', null, null],
    ]);
    const deck = await service<{ d: { cards: Listed[] } }>('select public.anki_deck($1) as d', [
      leafOf(BC),
    ]);
    expect(deck[0]!.d.cards.map((c) => c.noteGuid)).toEqual(['bc-4', 'bc-3', 'bc-1', 'bc-2']);
  });

  it('a priority out of 1 to 3 does not go in', async () => {
    await applyMigration(db, 'content', MIGRATION);
    await expect(
      q(`update public.anki_cards set priority = 4 where note_guid = 'bc-1'`),
    ).rejects.toThrow(/anki_cards_priority_check/);
  });
});
