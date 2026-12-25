// The content database asked directly, with the part of supabase-js's client that the repositories of ../supabase use:
// until the change to AWS the two sites run the same repositories, each with its client.
import type { DbErrorLike } from '@qv/schema/database';
import type { ContentClient } from '../supabase/client';
import type { RawRpc } from '../supabase/rawRpc';
import { SERVICE, quoted } from './call';
import type { Database } from './call';

type Answer = { data: unknown; error: null } | { data: null; error: DbErrorLike };

async function answered(read: () => Promise<string>): Promise<Answer> {
  try {
    return { data: JSON.parse(await read()) as unknown, error: null };
  } catch (e) {
    const { message, code, detail, hint } = e as Error & Record<'code' | 'detail' | 'hint', string>;
    return { data: null, error: { message, code, details: detail, hint } };
  }
}

/** `name:column->key` and `column`, as PostgREST writes them. */
function columnOf(text: string): string {
  const [, alias, column, key] = /^(?:(\w+):)?(\w+)(?:->(\w+))?$/.exec(text.trim()) ?? [];
  if (!column) throw new Error(`not a column: ${text}`);
  return `${quoted(column)}${key ? `->'${key}'` : ''} as ${quoted(alias ?? column)}`;
}

function tableOf(db: Database, schema: string, table: string) {
  return {
    select(columns: string) {
      const where: string[] = [];
      const values: unknown[] = [];
      const rows = () => {
        const sql =
          `select ${columns.split(',').map(columnOf).join(', ')} from ${quoted(schema)}.${quoted(table)}` +
          (where.length ? ` where ${where.join(' and ')}` : '');
        return answered(() =>
          db.read(
            SERVICE,
            `select coalesce(json_agg(t), '[]')::text as body from (${sql}) t`,
            values,
          ),
        );
      };
      const query = {
        eq(column: string, value: unknown) {
          values.push(value);
          where.push(`${quoted(column)} = $${String(values.length)}`);
          return query;
        },
        async maybeSingle(): Promise<Answer> {
          const r = await rows();
          return r.error ? r : { data: (r.data as unknown[])[0] ?? null, error: null };
        },
        then: (ok: (a: Answer) => unknown, no?: (e: unknown) => unknown) => rows().then(ok, no),
      };
      return query;
    },
  };
}

function functionOf(db: Database, schema: string, name: string, args: object) {
  const run = () => answered(() => db.call(SERVICE, schema, name, args));
  return {
    /** PostgREST gives a set in pages of 1000; here it all comes in the first. */
    range: async (from: number): Promise<Answer> =>
      from === 0 ? run() : { data: [], error: null },
    then: (ok: (a: Answer) => unknown, no?: (e: unknown) => unknown) => run().then(ok, no),
  };
}

export function postgresContentClient(db: Database): ContentClient {
  const at = (schema: string) => ({
    schema: at,
    from: (table: string) => tableOf(db, schema, table),
    rpc: (name: string, args: object = {}) => functionOf(db, schema, name, args),
  });
  return at('public') as unknown as ContentClient;
}

/** The functions whose answer goes out as the database wrote it. */
export function postgresRawRpc(
  db: Database,
  schema: 'public' | 'draft',
): RawRpc<'public' | 'draft'> {
  return async (name, args) => {
    const text = await db.call(SERVICE, schema, name, args);
    return new Response(text).body!;
  };
}
