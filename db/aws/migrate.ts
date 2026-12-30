// Brings a database of AWS up to date: db/base.sql, the migrations born in Supabase and the ones of AWS alone, each once.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type AwsDatabase = 'content' | 'users';

/** What is used of a `pg` client, and of PGlite in the tests: `exec` takes several statements at once. */
export interface MigrationClient {
  exec(sql: string): Promise<unknown>;
  query(sql: string, values?: unknown[]): Promise<{ rows: unknown[] }>;
}

export interface Migration {
  name: string;
  sql: string;
}

/**
 * The jobs inside the database, that Supabase runs with pg_cron: in AWS a scheduler outside it calls the same functions.
 * Aurora offers the extension but does not load it, so creating it would fail.
 */
const CRON_BLOCK =
  /do \$\$\s*begin\s*if exists \(select 1 from pg_(?:available_extensions|extension) where (?:ext)?name = 'pg_cron'\)[\s\S]*?end \$\$;/g;

const sqlFiles = (folder: string): Migration[] =>
  (existsSync(folder) ? readdirSync(folder) : [])
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(folder, name), 'utf8') }));

/** Supabase's owner is `postgres`; without naming one, the default privileges are those of who runs the migration. */
const OWNER = / for role postgres\b/g;

const forAws = (sql: string) => sql.replace(CRON_BLOCK, '').replace(OWNER, '');

/** In order; `root` is the folder that has base.sql, content/ and users/. */
export function migrationsOf(name: AwsDatabase, root: string): Migration[] {
  const supabase = sqlFiles(join(root, name, 'supabase', 'migrations'));
  return [
    { name: 'base.sql', sql: readFileSync(join(root, 'base.sql'), 'utf8') },
    ...supabase.map((m) => ({ ...m, sql: forAws(m.sql) })),
    ...sqlFiles(join(root, name, 'aws')).map((m) => ({ ...m, name: `aws/${m.name}` })),
  ];
}

const hashOf = (sql: string) => createHash('sha256').update(sql).digest('hex');

const START = `
create schema if not exists qv;
create table if not exists qv.migrations (
  name text primary key,
  hash text not null,
  applied_at timestamptz not null default now()
);`;

export interface MigrationHooks {
  before?: () => Promise<unknown>;
  after?: () => Promise<unknown>;
}

/** Applies what is missing (each file in its own transaction, wrapped by `hooks`), and says which. One runner at a time. */
export async function migrate(
  db: MigrationClient,
  migrations: Migration[],
  hooks: MigrationHooks = {},
): Promise<string[]> {
  await db.query(`select pg_advisory_lock(hashtextextended('qv.migrations', 0))`);
  try {
    await db.exec(START);
    const { rows } = await db.query('select name, hash from qv.migrations');
    const applied = new Map(
      (rows as { name: string; hash: string }[]).map((r) => [r.name, r.hash]),
    );
    const changed = migrations.find(
      (m) => (applied.get(m.name) ?? hashOf(m.sql)) !== hashOf(m.sql),
    );
    if (changed) throw new Error(`${changed.name} changed after it was applied`);
    const missing = migrations.filter((m) => !applied.has(m.name));
    for (const m of missing) await apply(db, m, hooks);
    return missing.map((m) => m.name);
  } finally {
    await db.query(`select pg_advisory_unlock(hashtextextended('qv.migrations', 0))`);
  }
}

async function apply(db: MigrationClient, { name, sql }: Migration, hooks: MigrationHooks) {
  try {
    await db.exec('begin');
    if (hooks.before) await hooks.before();
    await db.exec(sql);
    if (hooks.after) await hooks.after();
    await db.query('insert into qv.migrations (name, hash) values ($1, $2)', [name, hashOf(sql)]);
    await db.exec('commit');
  } catch (error) {
    await db.exec('rollback');
    throw new Error(`${name}: ${(error as Error).message}`, { cause: error });
  }
}
