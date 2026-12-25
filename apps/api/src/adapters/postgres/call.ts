// Runs a function or a read in the role of who asks, in a transaction of its own, and gives back its JSON as text: what
// PostgREST does, with the database beside.
import { databaseError } from '@qv/schema/database';

/** What is used of a `pg` pool. */
export interface Connections {
  connect(): Promise<Connection>;
}
interface Connection {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[] }>;
  release(broken?: boolean): void;
}

export interface Caller {
  role: 'authenticated' | 'service_role';
  /** What `auth.uid()` and `auth.jwt()` read. */
  claims?: object;
  /** What the functions read of the request (`request.headers`), with their names in lower case. */
  headers?: Record<string, string>;
}

export const SERVICE: Caller = { role: 'service_role' };

interface DatabaseFunction {
  /** Its result is already JSON. */
  json: boolean;
  set: boolean;
  /** Its columns have names: with only one, Postgres would give its values and not rows. */
  named: boolean;
  /** It gives nothing back. */
  empty: boolean;
  /** Its arguments of type `json` or `jsonb`: any value goes as JSON, a list too. */
  jsonArgs: string[];
  /** The time it says it needs: Postgres only obeys it when it is set before the call. */
  timeout: string | null;
}

/** A name that goes into the SQL: ours, never what someone typed. */
export function quoted(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`not a name of the database: ${name}`);
  return `"${name}"`;
}

const FUNCTIONS = `
  select p.proname as name, p.proretset as set, p.prorettype in ('json'::regtype, 'jsonb'::regtype) as json,
         p.prorettype = 'void'::regtype as empty, coalesce('t' = any(p.proargmodes), false) as named,
         array(select p.proargnames[n + 1] from generate_subscripts(p.proargtypes, 1) as n
                where p.proargtypes[n] in ('json'::regtype, 'jsonb'::regtype)) as "jsonArgs",
         (select substr(c, 19) from unnest(p.proconfig) c where c like 'statement_timeout=%') as timeout
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = $1`;

type Row = DatabaseFunction & { name: string };

export interface Database {
  /** The JSON text of `select … as body`. */
  read(caller: Caller, sql: string, values: unknown[], timeout?: string | null): Promise<string>;
  /** The JSON text of what the function gives; a set is a list. */
  call(caller: Caller, schema: string, name: string, args: object): Promise<string>;
}

/** A list for an argument that is not JSON is a Postgres array, which `pg` writes itself. */
const valueOf = (v: unknown, json: boolean) => (json && v !== null ? JSON.stringify(v) : v);

export function databaseOf(connections: Connections): Database {
  const known = new Map<string, Map<string, DatabaseFunction>>();

  async function read(caller: Caller, sql: string, values: unknown[], timeout?: string | null) {
    const connection = await connections.connect();
    let broken = false;
    try {
      await connection.query('begin');
      await connection.query(
        `select set_config('role', $1, true), set_config('request.jwt.claims', $2, true),
                set_config('statement_timeout', coalesce($3, current_setting('statement_timeout')), true),
                set_config('request.headers', $4, true)`,
        [
          caller.role,
          JSON.stringify(caller.claims ?? { role: caller.role }),
          timeout ?? null,
          JSON.stringify(caller.headers ?? {}),
        ],
      );
      const { rows } = await connection.query(sql, values);
      await connection.query('commit');
      return (rows[0] as { body: string | null }).body ?? 'null';
    } catch (e) {
      await connection.query('rollback').catch(() => {
        broken = true;
      });
      throw e;
    } finally {
      connection.release(broken);
    }
  }

  async function functionOf(schema: string, name: string) {
    const found = known.get(schema)?.get(name);
    if (found) return found;
    // Asked again for one that is not there: a migration may have just added it.
    const text = await read(
      SERVICE,
      `select coalesce(json_agg(f), '[]')::text as body from (${FUNCTIONS}) f`,
      [schema],
    );
    const all = new Map((JSON.parse(text) as Row[]).map((f) => [f.name, f]));
    known.set(schema, all);
    const now = all.get(name);
    if (!now) {
      throw databaseError({ code: 'PGRST202', message: `no function ${schema}.${name}` });
    }
    return now;
  }

  return {
    read,
    async call(caller, schema, name, args) {
      const fn = await functionOf(schema, name);
      const given = Object.entries(args).filter(([, v]) => v !== undefined);
      const list = given.map(([k], i) => `${quoted(k)} => $${String(i + 1)}`).join(', ');
      const run = `${quoted(schema)}.${quoted(name)}(${list})`;
      const sql = fn.set
        ? `select coalesce(json_agg(t), '[]')::text as body from ${fn.named ? `(select * from ${run})` : run} t`
        : fn.empty
          ? `select null::text as body from ${run}`
          : `select ${fn.json ? run : `to_json(${run})`}::text as body`;
      const values = given.map(([k, v]) => valueOf(v, fn.jsonArgs.includes(k)));
      return read(caller, sql, values, fn.timeout);
    },
  };
}
