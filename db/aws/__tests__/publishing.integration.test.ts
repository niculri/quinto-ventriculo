// «Publicaciones»: publishing pieces apart, all or nothing, what waits, withdrawing, and where a renumbered card goes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
let db: PGlite;

/** publish_items() as the migration of the decks leaves it, without what it needs of the rest of the content. */
const publishItemsOfNow = () =>
  /create or replace function publishing\.publish_items[\s\S]*?\nend \$\$;/.exec(
    read('content/aws/20261225200000_publishing_decks.sql'),
  )![0];

beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(read('base.sql'));
  await db.exec(read('content/aws/20261224100000_publishing.sql'));
  await db.exec(publishItemsOfNow());
  await db.exec('set role service_role; set search_path = publishing');
});
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec(`delete from publication_items; delete from publications; delete from card_owners;
    delete from card_changes; delete from withdrawn_images; delete from version_images; delete from version_entries;
    update items set live_version = null; delete from item_versions; delete from items; delete from parts;`);
});

/** A version of a deck; each card is `key` or `key=identity`. */
async function deck(id: string, version: number, cards: string[], base: number | null = null) {
  await db.query(
    `insert into items (id, kind, title) values ($1, 'deck', $1) on conflict do nothing`,
    [id],
  );
  await db.query(
    `insert into item_versions (item_id, version, base_version, content_hash, schema_version, status, uploaded_by)
     values ($1, $2, $3, 'h', 1, 'ready', 'a')`,
    [id, version, base],
  );
  await db.query(`insert into parts values ('p', '{}') on conflict do nothing`);
  for (const [i, card] of cards.entries()) {
    const [key, identity = key] = card.split('=');
    await db.query(
      `insert into version_entries (item_id, version, key, identity, deck_id, position, hash, source_ord)
       values ($1, $2, $3, $4, $1, $5, 'p', 0)`,
      [id, version, key, identity, i],
    );
  }
}

type Move = [id: string, from: number | null, to: number | null];
const publish = (...moves: Move[]) =>
  db.query(`select publish_items($1, 'a')`, [
    JSON.stringify(moves.map(([id, from, to]) => ({ id, from, to }))),
  ]);
const live = async () => {
  const { rows } = await db.query<{ id: string; v: number | null }>(
    'select id, live_version as v from items order by id',
  );
  return Object.fromEntries(rows.map((r) => [r.id, r.v]));
};
const change = async (key: string) => {
  const { rows } = await db.query('select deck_id, to_key from card_changes where key = $1', [key]);
  return rows[0];
};

it('publishes a piece and leaves the others as they were', async () => {
  await deck('d1', 1, ['a']);
  await deck('d2', 1, ['b']);
  await publish(['d1', null, 1]);
  expect(await live()).toEqual({ d1: 1, d2: null });
});

it('publishes none when one of them cannot', async () => {
  await deck('d1', 1, ['a']);
  await deck('d2', 1, ['b']);
  await db.exec(`update item_versions set status = 'failed' where item_id = 'd2'`);
  await expect(publish(['d1', null, 1], ['d2', null, 1])).rejects.toThrow('not_ready: d2');
  expect(await live()).toEqual({ d1: null, d2: null });
});

it('says when what was live is not what the page showed', async () => {
  await deck('d1', 1, ['a']);
  await deck('d1', 2, ['a']);
  await publish(['d1', null, 1]);
  await expect(publish(['d1', null, 2])).rejects.toThrow('changed_since: d1');
});

it('sends back to be compared a version that waited on another one', async () => {
  await deck('d1', 1, ['a']);
  await deck('d1', 2, ['a', 'b']);
  await publish(['d1', null, 1]);
  const { rows } = await db.query(
    `select status, base_version from item_versions where item_id = 'd1' and version = 2`,
  );
  expect(rows[0]).toEqual({ status: 'preparing', base_version: 1 });
});

it('refuses a version compared with another one than the live one, but gives back an old one', async () => {
  await deck('d1', 1, ['a']);
  await publish(['d1', null, 1]);
  await deck('d1', 2, ['a'], 1);
  await deck('d1', 3, ['a'], 1);
  await publish(['d1', 1, 3]);
  await expect(publish(['d1', 3, 2])).rejects.toThrow('not_ready: d1');
  await publish(['d1', 3, 1]);
  expect(await live()).toEqual({ d1: 1 });
});

it('takes the progress of a renumbered card to its new number, and back', async () => {
  await deck('d1', 1, ['a:0=x']);
  await publish(['d1', null, 1]);
  await deck('d1', 2, ['a:1=x'], 1);
  await publish(['d1', 1, 2]);
  expect(await change('a:0')).toEqual({ deck_id: null, to_key: 'a:1' });
  await publish(['d1', 2, 1]);
  expect(await change('a:1')).toEqual({ deck_id: null, to_key: 'a:0' });
  expect(await change('a:0')).toEqual({ deck_id: 'd1', to_key: null });
});

it('asks for both decks when a card moves between them', async () => {
  await deck('d1', 1, ['a']);
  await publish(['d1', null, 1]);
  await deck('d1', 2, [], 1);
  await deck('d2', 1, ['a']);
  await expect(publish(['d2', null, 1])).rejects.toThrow('goes_with: d1');
  await publish(['d1', 1, 2], ['d2', null, 1]);
  expect(await change('a')).toEqual({ deck_id: 'd2', to_key: null });
});

it('withdraws with its reason and gives it back', async () => {
  await deck('d1', 1, ['a']);
  await publish(['d1', null, 1]);
  await publish(['d1', 1, null]);
  expect(await live()).toEqual({ d1: null });
  expect(await change('a')).toEqual({ deck_id: null, to_key: null });
  await publish(['d1', null, 1]);
  expect(await change('a')).toEqual({ deck_id: 'd1', to_key: null });
});

it('never publishes a withdrawn image', async () => {
  await deck('d1', 1, ['a']);
  await db.exec(`insert into version_images values ('d1', 1, 'img');
    insert into withdrawn_images (image_hash, reason) values ('img', 'r')`);
  await expect(publish(['d1', null, 1])).rejects.toThrow('withdrawn_image: d1');
});

it('is closed to the students', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`reset role; set role ${role}`);
    await expect(db.query('select * from publishing.items')).rejects.toThrow('permission denied');
  }
  await db.exec('reset role; set role service_role');
});
