// What a student reads and saves of their own (and an administrator, of the panel) in the users' database, asked with
// their session: the database decides what each one may do.
import type { DbErrorLike } from '@qv/schema/database';
import type { StudentFunction, StudentRowsArgs, StudentRowsName } from '@qv/schema/user';

export interface StudentCaller {
  token: string;
  /** Up to which content change the page has its cards' decks. */
  cardSync?: string;
}

export type StudentAnswer =
  | { ok: true; body: string | ReadableStream<Uint8Array> }
  | { ok: false; status: 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503; error: DbErrorLike };

export interface StudentData {
  call(caller: StudentCaller, fn: StudentFunction, args: object): Promise<StudentAnswer>;
  rows<N extends StudentRowsName>(
    caller: StudentCaller,
    name: N,
    args: StudentRowsArgs<N>,
  ): Promise<StudentAnswer>;
}

const UNAVAILABLE: StudentAnswer = {
  ok: false,
  status: 503,
  error: { message: 'no users database' },
};

export const NO_STUDENT_DATA: StudentData = {
  call: () => Promise.resolve(UNAVAILABLE),
  rows: () => Promise.resolve(UNAVAILABLE),
};
