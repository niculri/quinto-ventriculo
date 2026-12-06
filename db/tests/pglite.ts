// In-memory test databases (PGlite) with the fake Supabase and the migrations of db/users or db/content.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { databaseFrom, migratedDatabase } from './migrated';

export type { PGlite };
export { OWNER_EMAIL } from './migrated';

const HERE = import.meta.dirname;

/**
 * The databases already built in this test process, as data-directory dumps by their migrations: loading a dump
 * takes a fraction of applying every migration again, and each call still gets a database of its own.
 */
const built = new Map<string, Promise<Blob>>();

/**
 * The databases handed out and not closed yet, apart by when they were asked for: inside a test (or its
 * beforeEach) or outside one (beforeAll, the top of the file). Each open database holds some 300 MB and a
 * worker runs many test files, so tests/setup.ts closes them all after each file; a file that makes one per
 * test calls closeAfterEachTest().
 */
const open = { test: new Set<PGlite>(), file: new Set<PGlite>() };

function track(db: PGlite): PGlite {
  open[expect.getState().currentTestName ? 'test' : 'file'].add(db);
  return db;
}

export async function closeDatabases(of: 'test' | 'file'): Promise<void> {
  const all = of === 'file' ? [...open.test, ...open.file] : [...open.test];
  open.test.clear();
  if (of === 'file') open.file.clear();
  await Promise.all(all.filter((db) => !db.closed).map((db) => db.close()));
}

/** For a test file whose tests make their own databases and share none made inside a test. */
export function closeAfterEachTest(): void {
  afterEach(() => closeDatabases('test'));
}

/**
 * An in-memory database with the fake Supabase and every migration of `db/<name>`, in the order of their
 * names, or in `order` (the files it names first, in that order; the rest after, by name): the order they
 * were pasted into Supabase when it is not the order of their names.
 */
export async function createDatabase(
  name: 'users' | 'content',
  order: string[] = [],
  /** Stop before this migration (to test it on a database with data of the previous ones). */
  until?: string,
): Promise<PGlite> {
  const key = JSON.stringify([name, order, until ?? null]);
  let dump = built.get(key);
  if (!dump) {
    dump = createFreshDatabase(name, order, until)
      .then(async (db) => {
        const data = await db.dumpDataDir('none');
        await db.close();
        return data;
      })
      .catch((error: unknown) => {
        built.delete(key);
        throw error;
      });
    built.set(key, dump);
  }
  return track(await databaseFrom(await dump));
}

/**
 * Like createDatabase, but applying every migration now: for what depends on when the database was made (the
 * numbers of the content's card changes start at that time).
 */
export async function createFreshDatabase(
  name: 'users' | 'content',
  order: string[] = [],
  until?: string,
): Promise<PGlite> {
  return track(await migratedDatabase(name, order, until));
}

export async function applyMigration(db: PGlite, name: 'users' | 'content', file: string) {
  await db.exec(readFileSync(join(HERE, '..', name, 'supabase', 'migrations', file), 'utf8'));
}

export async function asUser<T>(
  db: PGlite,
  claims: { sub: string; email: string } | null,
  fn: (tx: Pick<PGlite, 'query'>) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify(claims ?? {}),
    ]);
    await tx.exec(`set local role ${claims ? 'authenticated' : 'anon'}`);
    return fn(tx);
  });
}
