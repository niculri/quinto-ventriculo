// Copies the rows of a database of Supabase into the one migrate.ts made in AWS, and compares them table by table. The
// source is only read, in one snapshot; the target changes whole or not at all.
import type pg from 'pg';
import type { AwsDatabase } from './migrate';

/** Of Supabase's accounts, only who each one is: the sessions stay behind, everybody signs in again. */
const ACCOUNTS = ['auth.users', 'auth.identities'];
/** What each server works out by itself: the numbers of Supabase's transactions mean nothing in another one. */
const OWN = ['public.release_writes', 'public.release_fingerprint_cache'];
const BATCH = 1000;

export interface Table {
  /** With its schema, quoted. */
  name: string;
  /** Quoted. */
  columns: string[];
  /** Its columns that may be left out: they have a value of their own, or none. */
  optional: string[];
}

/** The tables of `db`, with the columns that can be written: a generated one is worked out again. */
async function tablesOf(db: pg.Client, name: AwsDatabase): Promise<Table[]> {
  const { rows } = await db.query<Table>(
    `select format('%I.%I', n.nspname, c.relname) as name,
            array_agg(quote_ident(a.attname) order by a.attname collate "C") as columns,
            coalesce(array_agg(quote_ident(a.attname)::text) filter (where a.atthasdef or not a.attnotnull), '{}') as optional
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
      where c.relkind = 'r'
        and (n.nspname = 'public' or format('%s.%s', n.nspname, c.relname) = any ($1))
      group by 1 order by 1`,
    [name === 'users' ? ACCOUNTS : []],
  );
  return rows;
}

/** The tables with the columns to copy. What one side has and the other does not would be lost without a word: only what
 *  the target added, with a value of its own or none, stays out. */
export function tablesToCopy(source: Table[], target: Table[]): Table[] {
  const was = new Set(source.flatMap((t) => t.columns.map((c) => `${t.name} ${c}`)));
  const tables = target.map(({ name, columns, optional }) => ({
    name,
    columns: columns.filter((c) => was.has(`${name} ${c}`) || !optional.includes(c)),
    optional,
  }));
  const listOf = (all: Table[]) => all.map((t) => `${t.name} (${t.columns.join(', ')})`);
  const [from, to] = [listOf(source), listOf(tables)];
  const apart = [...from.filter((t) => !to.includes(t)), ...to.filter((t) => !from.includes(t))];
  if (apart.length > 0) throw new Error(`Not the same tables: ${apart.join('; ')}`);
  return tables;
}

/** Each row travels as Postgres writes it, so that nothing is lost in between (a JSON null is not an empty column). */
async function copyTable(from: pg.Client, to: pg.Client, { name, ...table }: Table) {
  const columns = table.columns.join(', ');
  await to.query(
    `create temp table moving on commit drop as select ${columns} from ${name} with no data`,
  );
  await from.query(
    `declare source no scroll cursor for select whole_row::text as r from (select ${columns} from ${name}) whole_row`,
  );
  const next = () => from.query<{ r: string }>(`fetch ${BATCH} from source`);
  let batch = await next();
  while (batch.rows.length > 0) {
    // The next rows come while these are written: the two servers are in different countries.
    const [following] = await Promise.all([
      next(),
      to.query(
        `insert into ${name} (${columns}) overriding system value select * from unnest($1::moving[])`,
        [batch.rows.map((row) => row.r)],
      ),
    ]);
    batch = following;
  }
  await from.query('close source');
  await to.query('drop table moving');
}

/** The numbers that each side gives next. */
async function copySequences(from: pg.Client, to: pg.Client) {
  const { rows } = await from.query<{ name: string; last: string }>(
    `select format('%I.%I', schemaname, sequencename) as name, last_value::text as last
       from pg_sequences where schemaname = 'public' and last_value is not null`,
  );
  for (const { name, last } of rows)
    await to.query('select setval($1::regclass, $2)', [name, last]);
}

/** How many rows and the sum of their fingerprints, whatever their order. */
async function fingerprint(db: pg.Client, { name, columns }: Table) {
  const { rows } = await db.query<{ n: number; sum: string | null }>(
    `select count(*)::int as n, sum(('x' || left(md5(whole_row::text), 15))::bit(60)::bigint)::text as sum
       from (select ${columns.join(', ')} from ${name}) whole_row`,
  );
  return rows[0]!;
}

/** The tables whose rows are not the same on both sides, and how many rows there are. */
async function compare(from: pg.Client, to: pg.Client, tables: Table[]) {
  const different: string[] = [];
  let total = 0;
  for (const table of tables) {
    const [was, is] = await Promise.all([fingerprint(from, table), fingerprint(to, table)]);
    total += is.n;
    if (was.n !== is.n || was.sum !== is.sum) different.push(table.name);
  }
  return { different, total };
}

/** Both write a value with the same letters; Supabase's own setting rounds the decimals. */
const SAME_TEXT = `set local extra_float_digits = 1; set local timezone = 'UTC'; set local datestyle = 'ISO, MDY'; set local statement_timeout = 0`;

/** The triggers that fire even in a replica (what notes each write of the content), stopped while `work` runs. */
async function withoutTriggers<T>(to: pg.Client, work: () => Promise<T>): Promise<T> {
  const { rows } = await to.query<{ name: string; on: string }>(
    `select quote_ident(tgname) as name, tgrelid::regclass::text as on
       from pg_trigger where not tgisinternal and tgenabled = 'A'`,
  );
  for (const t of rows) await to.query(`alter table ${t.on} disable trigger ${t.name}`);
  const result = await work();
  for (const t of rows) await to.query(`alter table ${t.on} enable always trigger ${t.name}`);
  return result;
}

/** The versions of what was there before (db/content/aws): of other rows, they would be a way back to something else.
 *  The images that may not be published again stay: they are of no version. */
async function piecesOf(db: pg.Client): Promise<string[]> {
  const { rows } = await db.query<{ name: string }>(
    `select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname = 'publishing' and tablename <> 'withdrawn_images'`,
  );
  return rows.map((t) => t.name);
}

/** Replaces everything `to` has and says how many rows. Its triggers and foreign keys rest meanwhile: the rows already went through them. */
export async function copyDatabase(
  name: AwsDatabase,
  from: pg.Client,
  to: pg.Client,
): Promise<number> {
  await from.query('begin transaction isolation level repeatable read read only');
  await from.query(SAME_TEXT);
  await to.query('begin');
  try {
    await to.query(`${SAME_TEXT}; set local session_replication_role = replica`);
    const all = await tablesOf(to, name);
    // Supabase's accounts have many more columns than the site uses.
    const isAccount = (t: Table) => ACCOUNTS.includes(t.name);
    const ofTheSite = tablesToCopy(
      (await tablesOf(from, name)).filter((t) => !isAccount(t)),
      all.filter((t) => !isAccount(t)),
    );
    const tables = [...all.filter(isAccount), ...ofTheSite].filter((t) => !OWN.includes(t.name));
    await withoutTriggers(to, async () => {
      const replaced = [...all.map((t) => t.name), ...(await piecesOf(to))];
      await to.query(`truncate ${replaced.join(', ')} cascade`);
      for (const table of tables) await copyTable(from, to, table);
    });
    await copySequences(from, to);
    const { different, total } = await compare(from, to, tables);
    if (different.length > 0) throw new Error(`Not the same: ${different.join(', ')}`);
    await to.query('commit');
    return total;
  } catch (error) {
    await to.query('rollback');
    throw error;
  } finally {
    await from.query('rollback');
  }
}
