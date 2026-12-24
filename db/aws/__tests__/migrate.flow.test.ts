// The migrations as AWS applies them: without the jobs of pg_cron, each once, and all or nothing.
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { afterEach, describe, expect, it } from 'vitest';
import { migrate, migrationsOf } from '../migrate';
import type { AwsDatabase, MigrationClient } from '../migrate';
import { API_ROLE } from '../server';

const ROOT = join(import.meta.dirname, '..', '..');
const open: PGlite[] = [];

async function empty(): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { unaccent } });
  open.push(db);
  return db;
}

const client = (db: PGlite): MigrationClient => db;

afterEach(async () => {
  await Promise.all(open.splice(0).map((db) => db.close()));
});

describe('migrationsOf', () => {
  it.each<AwsDatabase>(['content', 'users'])('leaves nothing of Supabase alone in %s', (name) => {
    const all = migrationsOf(name, ROOT);
    expect(all[0]!.name).toBe('base.sql');
    for (const m of all)
      expect(m.sql, m.name).not.toMatch(/perform cron\.|extension[^\n]*pg_cron with|role postgres/);
  });
});

describe('migrate', () => {
  it('applies each file once', async () => {
    const db = await empty();
    const all = migrationsOf('users', ROOT);
    expect(await migrate(client(db), all)).toEqual(all.map((m) => m.name));
    expect(await migrate(client(db), all)).toEqual([]);
  });

  it('leaves nothing of a file that fails and goes on from it the next time', async () => {
    const db = await empty();
    const good = { name: '1.sql', sql: 'create table a (x int);' };
    const bad = { name: '2.sql', sql: 'create table b (x int); select nothing_here();' };
    await expect(migrate(client(db), [good, bad])).rejects.toThrow('2.sql');
    const fixed = { ...bad, sql: 'create table b (x int);' };
    expect(await migrate(client(db), [good, fixed])).toEqual(['2.sql']);
  });

  it('refuses a file that changed after it was applied', async () => {
    const db = await empty();
    await migrate(client(db), [{ name: '1.sql', sql: 'select 1;' }]);
    const again = migrate(client(db), [{ name: '1.sql', sql: 'select 2;' }]);
    await expect(again).rejects.toThrow('1.sql changed');
  });
});

describe('the role of the API', () => {
  it('sees nothing by itself and becomes a role inside a transaction', async () => {
    const db = await empty();
    await migrate(client(db), migrationsOf('users', ROOT));
    await db.exec(API_ROLE);
    await db.exec('set session authorization qv_api');
    await expect(db.query('select * from public.profiles')).rejects.toThrow('permission denied');
    const role = await db.transaction(async (tx) => {
      await tx.exec('set local role authenticated');
      return tx.query<{ r: string }>('select current_user as r');
    });
    expect(role.rows[0]!.r).toBe('authenticated');
  });
});
