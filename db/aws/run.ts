// Leaves a server of AWS up to date: its databases, their migrations and their roles. Aurora's network lets nobody in
// from outside, so a Lambda beside it calls this.
import pg from 'pg';
import { copyDatabase } from './copy';
import { migrate, migrationsOf } from './migrate';
import type { AwsDatabase, MigrationClient } from './migrate';
import {
  API_ROLE,
  BACKUP_ROLE,
  DROP_SERVICE_POLICIES,
  SERVICE_POLICIES,
  databaseName,
  ensureDatabases,
} from './server';

const NAMES: AwsDatabase[] = ['content', 'users'];

/** The server's owner; `root` is the folder with base.sql, content/ and users/. */
export interface RunOptions {
  owner: pg.ClientConfig;
  root: string;
}

const isEmpty = async (db: MigrationClient) => {
  const { rows } = await db.query(
    `select count(*)::int as n from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'r' and n.nspname not in ('pg_catalog', 'information_schema')`,
  );
  return (rows as { n: number }[])[0]!.n === 0;
};

async function connected<T>(config: pg.ClientConfig, work: (client: pg.Client) => Promise<T>) {
  // Aurora may be asleep: it takes some 15 s to wake up.
  const client = new pg.Client({ connectionTimeoutMillis: 60_000, ...config });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

export async function run({ owner, root }: RunOptions) {
  const inside = <T>(database: string, work: (db: MigrationClient) => Promise<T>) =>
    connected({ ...owner, database }, (client) =>
      work({
        exec: (sql) => client.query(sql),
        query: (sql, values) => client.query(sql, values),
      }),
    );
  const made = await inside('postgres', (server) =>
    ensureDatabases(server, (name) => inside(name, isEmpty)),
  );
  await inside('postgres', (server) => server.exec(BACKUP_ROLE));
  const applied: Record<string, string[]> = {};
  for (const name of NAMES) {
    applied[name] = await inside(databaseName(name), async (db) => {
      // Only content migrations may call rebuild_draft(), which stops on policies and on AWS's unused empty draft schema.
      const hooks =
        name === 'content'
          ? {
              before: () => db.exec(`${DROP_SERVICE_POLICIES}\nset local qv.discard_draft = 'on';`),
              after: () => db.exec(SERVICE_POLICIES),
            }
          : { after: () => db.exec(SERVICE_POLICIES) };
      const done = await migrate(db, migrationsOf(name, root), hooks);
      if (done.length === 0) await db.exec(SERVICE_POLICIES);
      return done;
    });
  }
  await inside('postgres', (server) => server.exec(API_ROLE));
  return { made, applied };
}

/** Replaces the rows of one of the databases with those of `source` (Supabase) and says how many there are. */
export const copyRows = (options: {
  name: AwsDatabase;
  owner: pg.ClientConfig;
  source: pg.ClientConfig;
}) =>
  connected(options.source, (from) =>
    connected({ ...options.owner, database: databaseName(options.name) }, (to) =>
      copyDatabase(options.name, from, to),
    ),
  );
