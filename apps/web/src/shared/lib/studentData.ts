// The student's own data (and the panel's lists) through the API: a function of the users' database or a read or write
// of their rows by its name. A refusal comes as the database said it, next to the status; nothing here throws.
import type { Database } from '@qv/db-types/users';
import { apiPaths } from '@qv/schema/http';
import type { DbErrorLike } from '@qv/schema/database';
import { CARD_SYNC_HEADER, DatabaseRefusal, STUDENT_ROWS } from '@qv/schema/user';
import type {
  StudentFunction,
  StudentRowsArgs,
  StudentRowsName,
  StudentRowsResult,
} from '@qv/schema/user';
import { fromDatabase } from './json';

type Functions = Database['public']['Functions'];
type ArgsOf<F extends StudentFunction> = [Functions[F]['Args']] extends [never]
  ? undefined
  : Functions[F]['Args'];

/** `status` 0: the request got no answer. */
export type Reply<T> =
  | { data: T; error: null; status: number }
  | { data: null; error: DbErrorLike; status: number };

interface AskOptions {
  /** Leaves at once, with the session as it is now, and arrives even if the page closes. */
  keepalive?: boolean;
  /** Up to which content change this page has its cards' decks. */
  cardSync?: number | null;
  timeout?: number;
}

export interface StudentDataClient {
  /** Whose session it is now. */
  user(): string | null;
  call<F extends StudentFunction>(
    fn: F,
    args?: ArgsOf<F>,
    options?: AskOptions,
  ): Promise<Reply<Functions[F]['Returns']>>;
  rows<N extends StudentRowsName>(
    name: N,
    args: StudentRowsArgs<N>,
  ): Promise<Reply<StudentRowsResult<N>>>;
  /** What a function gives, as it comes: to be saved as a file. */
  file(fn: StudentFunction): Promise<Reply<Blob>>;
}

interface SourceSession {
  /** Null when the browser sends the session by itself, in its cookie. */
  token: string | null;
  user: { id: string };
}

/** The part of the session this needs. */
export interface SessionSource {
  current(): Promise<SourceSession | null>;
  subscribe(onChange: (s: SourceSession | null) => void): () => void;
}

/** A request that takes longer got lost on the way: the slowest write, over tens of thousands of cards, takes seconds. */
const TIMEOUT_MS = 20_000;
/** The whole account's data takes longer. */
const FILE_TIMEOUT_MS = 120_000;

const refused = (status: number, error: DbErrorLike) => ({ data: null, error, status });

async function refusalOf(r: Response) {
  const said = DatabaseRefusal.safeParse(await r.json().catch(() => null));
  return refused(r.status, said.success ? said.data : { message: String(r.status) });
}

export function createStudentData(
  session: SessionSource,
  doFetch: typeof fetch = (...request) => fetch(...request),
): StudentDataClient {
  // Known at any moment: a page that is closing cannot wait for it.
  let now: SourceSession | null = null;
  session.subscribe((s) => {
    now = s;
  });

  async function ask<T>(
    name: string,
    args: object,
    options: AskOptions,
    read: (r: Response) => Promise<T>,
  ): Promise<Reply<T>> {
    try {
      const mine = options.keepalive ? now : await session.current();
      if (!mine) return refused(401, { message: 'no session' });
      const r = await doFetch(apiPaths.studentData(name), {
        method: 'POST',
        headers: {
          ...(mine.token ? { Authorization: `Bearer ${mine.token}` } : {}),
          'Content-Type': 'application/json',
          ...(typeof options.cardSync === 'number'
            ? { [CARD_SYNC_HEADER]: String(options.cardSync) }
            : {}),
        },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(options.timeout ?? TIMEOUT_MS),
        ...(options.keepalive ? { keepalive: true } : {}),
      });
      return r.ok ? { data: await read(r), error: null, status: r.status } : await refusalOf(r);
    } catch (e) {
      return refused(0, { message: String(e) });
    }
  }

  return {
    user: () => now?.user.id ?? null,
    call: (fn, args, options = {}) =>
      ask(fn, args ?? {}, options, (r) => r.json() as Promise<Functions[typeof fn]['Returns']>),
    rows: (name, args) =>
      ask(name, args, {}, async (r) =>
        fromDatabase(name, STUDENT_ROWS[name].returns, await r.json()),
      ) as Promise<Reply<StudentRowsResult<typeof name>>>,
    file: (fn) => ask(fn, {}, { timeout: FILE_TIMEOUT_MS }, (r) => r.blob()),
  };
}
