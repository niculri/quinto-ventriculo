// A student's rows and functions asked to PostgREST with their own token: the Worker only passes on what it says.
import { DatabaseRefusal } from '@qv/schema/user';
import type { StudentFunction } from '@qv/schema/user';
import type { StudentAnswer, StudentCaller, StudentData } from '../../ports/studentData';
import { UPSERT_KEY, rowsRequest } from '../studentRows';
import type { RowsRequest } from '../studentRows';

export interface StudentDataOptions {
  supabaseUrl: string;
  publishableKey: string;
  fetch?: typeof fetch;
}

/** The most rows PostgREST gives at once: a longer list is asked for in pages. */
const PAGE = 1000;

/** The functions that give rows, and what orders them from one page to the next. */
const PAGED: Partial<Record<StudentFunction, string>> = {
  answered_decks: 'deck_id',
  deck_progress: 'deck_id',
  first_answers_since: 'note_guid,ord',
};

const METHODS = { insert: 'POST', upsert: 'POST', update: 'PATCH', delete: 'DELETE' } as const;

function searchOf(request: RowsRequest): URLSearchParams {
  const search = new URLSearchParams();
  if (request.columns.length) search.set('select', request.columns.join(','));
  for (const [column, is, value] of request.where) {
    search.append(column, is === 'filled' ? 'not.is.null' : `${is}.${String(value)}`);
  }
  if (request.order.length) {
    const order = request.order.map((c) => (c.startsWith('-') ? `${c.slice(1)}.desc` : c));
    search.set('order', order.join(','));
  }
  return search;
}

function changeInit(change: NonNullable<RowsRequest['change']>, returns: boolean): RequestInit {
  const prefer = [`return=${returns ? 'representation' : 'minimal'}`];
  if (change.kind === 'upsert') prefer.push('resolution=merge-duplicates');
  return {
    method: METHODS[change.kind],
    headers: { Prefer: prefer.join(',') },
    ...(change.kind === 'delete'
      ? {}
      : { body: JSON.stringify(change.kind === 'update' ? change.row : change.rows) }),
  };
}

type Refused = Extract<StudentAnswer, { ok: false }>;
const PASSED_ON: ReadonlySet<number> = new Set([400, 401, 403, 404, 409, 429, 500]);
const isPassedOn = (status: number): status is Refused['status'] => PASSED_ON.has(status);

/** What is not one of PostgREST's own answers (Cloudflare's page for a database it cannot reach) is «later». */
async function refusalOf(r: Response): Promise<Refused> {
  const said = DatabaseRefusal.safeParse(await r.json().catch(() => null));
  const error = said.success ? said.data : { message: String(r.status) };
  return { ok: false, status: isPassedOn(r.status) ? r.status : 503, error };
}

/** How many rows a page brought: «0-999/*», or none. */
const rowsIn = (r: Response) => {
  const range = /^(\d+)-(\d+)\//.exec(r.headers.get('Content-Range') ?? '');
  return range ? Number(range[2]) - Number(range[1]) + 1 : 0;
};

export function supabaseStudentData(op: StudentDataOptions): StudentData {
  const base = `${op.supabaseUrl.replace(/\/+$/, '')}/rest/v1`;
  const doFetch = op.fetch ?? fetch;

  const ask = (caller: StudentCaller, path: string, search: URLSearchParams, init: RequestInit) => {
    const query = search.toString();
    return doFetch(`${base}/${path}${query ? `?${query}` : ''}`, {
      ...init,
      headers: {
        apikey: op.publishableKey,
        Authorization: `Bearer ${caller.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(caller.cardSync ? { 'x-card-sync': caller.cardSync } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  };

  async function whole(
    caller: StudentCaller,
    path: string,
    search: URLSearchParams,
    init: RequestInit,
  ): Promise<StudentAnswer> {
    const pages: string[] = [];
    search.set('limit', String(PAGE));
    for (let from = 0; ; from += PAGE) {
      search.set('offset', String(from));
      const r = await ask(caller, path, search, init);
      if (!r.ok) return refusalOf(r);
      // Without its brackets, to put the pages together without reading the rows.
      const rows = (await r.text()).trim().slice(1, -1);
      if (rows.trim()) pages.push(rows);
      if (rowsIn(r) < PAGE) return { ok: true as const, body: `[${pages.join(',')}]` };
    }
  }

  const once = async (r: Response): Promise<StudentAnswer> => {
    if (!r.ok) return refusalOf(r);
    // A function that gives nothing back answers 204.
    return { ok: true, body: r.status === 204 || !r.body ? 'null' : r.body };
  };

  /** A change that gives nothing back answers 201 or 204 with no body, which a stream does not tell. */
  const withoutBody = (answer: StudentAnswer): StudentAnswer =>
    answer.ok ? { ok: true, body: 'null' } : answer;

  const later = (e: unknown): StudentAnswer => {
    console.error(e);
    return { ok: false, status: 503, error: { message: 'the database did not answer' } };
  };

  return {
    call(caller, fn, args) {
      const init = { method: 'POST', body: JSON.stringify(args) };
      const order = PAGED[fn];
      return (
        order
          ? whole(caller, `rpc/${fn}`, new URLSearchParams({ order }), init)
          : ask(caller, `rpc/${fn}`, new URLSearchParams(), init).then(once)
      ).catch(later);
    },
    rows(caller, name, args) {
      const request = rowsRequest(name, args);
      const { change, limit, table } = request;
      const search = searchOf(request);
      if (!change && !limit) return whole(caller, table, search, { method: 'GET' }).catch(later);
      if (limit) search.set('limit', String(limit));
      if (change?.kind === 'upsert') search.set('on_conflict', UPSERT_KEY.join(','));
      const init = change ? changeInit(change, request.columns.length > 0) : { method: 'GET' };
      const answer = ask(caller, table, search, init).then(once);
      return answer.then(request.columns.length ? (a) => a : withoutBody, later);
    },
  };
}
