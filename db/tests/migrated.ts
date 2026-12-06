// A database in PGlite with the fake Supabase and every migration of db/users or db/content, outside the tests too
// (the demo's «Atlas anatomía»), and the content database as the importer calls it, as service_role.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import type { ContentDatabase } from '@qv/importer';

const HERE = import.meta.dirname;

export const OWNER_EMAIL = 'dueno@ug.uchile.cl';
const FRIEND_EMAIL = 'invitado@ug.uchile.cl';

/**
 * The rows the first migrations inserted in production (the real ones are not in the public code), with test
 * emails and at the same point, so that every later migration finds them as in production.
 */
const SEEDS: Record<string, string> = {
  '20261101000100_invites.sql': `insert into public.invited_emails (email, note) values
    ('${OWNER_EMAIL}', 'Autor'), ('${FRIEND_EMAIL}', 'Invitado de prueba');`,
  '20261101000500_admin.sql': `insert into public.admin_emails (email, note) values ('${OWNER_EMAIL}', 'Autor');`,
  // In production the site owner's row is marked after this migration, outside the public code.
  '20261116000000_admin_owner.sql': `update public.admin_emails set owner = true where email = '${OWNER_EMAIL}';`,
};

const migrations = (name: 'users' | 'content') => {
  const folder = join(HERE, '..', name, 'supabase', 'migrations');
  const files = readdirSync(folder)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  return { folder, files };
};

/** A database from a dump of `dumpDataDir()`. */
export const databaseFrom = (dump: Blob) =>
  PGlite.create({ loadDataDir: dump, extensions: { unaccent } });

/**
 * Every migration of `db/<name>`, in the order of their names, or in `order` (the files it names first, in that
 * order; the rest after, by name), stopping before `until`.
 */
export async function migratedDatabase(
  name: 'users' | 'content',
  order: string[] = [],
  until?: string,
): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { unaccent } });
  await db.exec(readFileSync(join(HERE, 'fakeSupabase.sql'), 'utf8'));
  const { folder, files } = migrations(name);
  for (const file of order) {
    if (!files.includes(file)) throw new Error(`No existe la migración ${file}`);
  }
  for (const file of [...order, ...files.filter((f) => !order.includes(f))]) {
    if (file === until) break;
    await db.exec(readFileSync(join(folder, file), 'utf8'));
    if (name === 'users' && SEEDS[file]) await db.exec(SEEDS[file]);
  }
  return db;
}

/** The text of every migration of `db/<name>`: whether a database dumped before is still the same. */
export function migrationsText(name: 'users' | 'content'): string {
  const { folder, files } = migrations(name);
  return files.map((f) => f + readFileSync(join(folder, f), 'utf8')).join('\n');
}

/** The content database as the importer and the commands call it (supabase-js `rpc`, as service_role), counting the calls. */
export function serviceRpc(
  getDb: () => PGlite,
  calls: { fn: string; args: Record<string, unknown> }[],
  schema: 'public' | 'draft' = 'public',
): ContentDatabase {
  return {
    async rpc(fn, args) {
      calls.push({ fn, args });
      const names = Object.keys(args);
      const isJson = (v: unknown) => v !== null && typeof v === 'object';
      const values = names.map((n) => (isJson(args[n]) ? JSON.stringify(args[n]) : args[n]));
      const list = names
        .map((n, i) => `${n} => $${i + 1}${isJson(args[n]) ? '::jsonb' : ''}`)
        .join(', ');
      try {
        const r = await getDb().transaction(async (tx) => {
          await tx.exec('set local role service_role');
          return tx.query<{ r: unknown }>(`select ${schema}.${fn}(${list}) as r`, values);
        });
        return { data: r.rows[0]!.r, error: null };
      } catch (e) {
        return { data: null, error: { message: (e as Error).message } };
      }
    },
  };
}
