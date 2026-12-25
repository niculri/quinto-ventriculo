// A student's rows and functions asked to Postgres itself, in the role and with the claims of their session: the same
// policies that answer PostgREST.
import { decodeJwt } from 'jose';
import type { StudentAnswer, StudentCaller, StudentData } from '../../ports/studentData';
import { UPSERT_KEY, rowsRequest } from '../studentRows';
import type { Condition, RowsRequest } from '../studentRows';
import { quoted } from './call';
import type { Caller, Database } from './call';

const OPERATORS = { eq: '=', gt: '>', gte: '>=', lt: '<' } as const;
const list = (names: string[], of = '') => names.map((n) => of + quoted(n)).join(', ');

function whereOf(conditions: Condition[], values: unknown[]): string {
  const all = conditions.map(([column, is, value]) => {
    if (is === 'filled') return `t.${quoted(column)} is not null`;
    values.push(value);
    return `t.${quoted(column)} ${OPERATORS[is]} $${String(values.length)}`;
  });
  return all.length ? ` where ${all.join(' and ')}` : '';
}

const orderOf = (order: string[]) =>
  order.length
    ? ` order by ${order.map((c) => (c.startsWith('-') ? `t.${quoted(c.slice(1))} desc` : `t.${quoted(c)}`)).join(', ')}`
    : '';

/** The statement of a change; its rows go as one JSON, read with the types of the table. */
function changeOf(request: RowsRequest, values: unknown[]): string {
  const { change } = request;
  const table = `public.${quoted(request.table)}`;
  if (!change || change.kind === 'delete') {
    return `delete from ${table} t${whereOf(request.where, values)}`;
  }
  if (change.kind === 'update') {
    values.push(JSON.stringify(change.row));
    const set = Object.keys(change.row).map((c) => `${quoted(c)} = r.${quoted(c)}`);
    return `update ${table} t set ${set.join(', ')} from jsonb_populate_record(null::${table}, $1) r${whereOf(request.where, values)}`;
  }
  values.push(JSON.stringify(change.rows));
  const columns = Object.keys(change.rows[0]!);
  const insert = `insert into ${table} as t (${list(columns)}) select ${list(columns, 'r.')} from jsonb_populate_recordset(null::${table}, $1) r`;
  if (change.kind === 'insert') return insert;
  const set = columns
    .filter((c) => !UPSERT_KEY.includes(c))
    .map((c) => `${quoted(c)} = excluded.${quoted(c)}`);
  return `${insert} on conflict (${list(UPSERT_KEY)}) do update set ${set.join(', ')}`;
}

/** The SQL of a request and its values: a read as a list, a change with what it gives back or nothing. */
function sqlOf(request: RowsRequest): { sql: string; values: unknown[] } {
  const values: unknown[] = [];
  const columns = list(request.columns, 't.');
  if (!request.change) {
    const rows = `select ${columns} from public.${quoted(request.table)} t${whereOf(request.where, values)}${orderOf(request.order)}`;
    const limited = request.limit ? `${rows} limit ${String(request.limit)}` : rows;
    return { sql: `select coalesce(json_agg(t), '[]')::text as body from (${limited}) t`, values };
  }
  const changed = changeOf(request, values);
  return {
    sql: columns
      ? `with t as (${changed} returning ${columns}) select coalesce(json_agg(t), '[]')::text as body from t`
      : `with t as (${changed} returning 1) select null::text as body from (select count(*) from t) n`,
    values,
  };
}

type Refused = Extract<StudentAnswer, { ok: false }>;

/** As PostgREST answers each SQLSTATE; without one, or with one of a database that is not there, «later». */
function statusOf(code: string | undefined): Refused['status'] {
  if (!code || !/^[0-9A-Z]{5}$|^PGRST/.test(code)) return 503;
  if (code === 'PGRST202' || code === '42883') return 404;
  if (/^(08|53|57P)/.test(code)) return 503;
  if (code === '42501' || code.startsWith('28')) return 403;
  if (code === '23503' || code === '23505') return 409;
  return /^(P0|22|23|42)/.test(code) ? 400 : 500;
}

function refusalOf(e: unknown): Refused {
  const { code, message, detail, hint, syscall } = e as Error &
    Partial<Record<'code' | 'detail' | 'hint' | 'syscall', string>>;
  // The network's own codes can look like Postgres's (EPIPE).
  const status = syscall ? 503 : statusOf(code);
  if (status < 500) return { ok: false, status, error: { code, message, details: detail, hint } };
  console.error(e);
  return { ok: false, status, error: { code, message: 'the database did not answer' } };
}

const callerOf = ({ token, cardSync }: StudentCaller): Caller => ({
  role: 'authenticated',
  claims: decodeJwt(token),
  ...(cardSync ? { headers: { 'x-card-sync': cardSync } } : {}),
});

const answered = (ask: () => Promise<string>): Promise<StudentAnswer> =>
  ask().then((body) => ({ ok: true, body }), refusalOf);

export function postgresStudentData(db: Database): StudentData {
  return {
    call: (caller, fn, args) => answered(() => db.call(callerOf(caller), 'public', fn, args)),
    rows(caller, name, args) {
      const request = rowsRequest(name, args);
      if (request.change && 'rows' in request.change && !request.change.rows.length) {
        return Promise.resolve({ ok: true, body: 'null' });
      }
      const { sql, values } = sqlOf(request);
      return answered(() => db.read(callerOf(caller), sql, values));
    },
  };
}
