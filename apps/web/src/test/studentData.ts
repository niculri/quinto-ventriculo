// The client of the student's data for tests: over a users' database in PGlite, through the API's own route, or over
// answers the test gives, with every request kept to look at.
import type { PGlite } from '@qv/db/testing';
import type { Person } from '@qv/db/postgrest';
import { studentDataFetch, tokenOf } from '@qv/api/testing';
import { API_PREFIX } from '@qv/schema/http';
import { createStudentData } from '../shared/lib/studentData';
import type { SessionSource } from '../shared/lib/studentData';

/** A session that stays as `who` says at each moment. */
const sessionOf = (who: () => { token: string; user: { id: string } } | null): SessionSource => ({
  current: async () => who(),
  subscribe: (onChange) => {
    onChange(who());
    return () => undefined;
  },
});

export const databaseClient = (db: PGlite, who: () => Person | null) =>
  createStudentData(
    sessionOf(() => {
      const person = who();
      return person && { token: tokenOf(person), user: { id: person.sub } };
    }),
    studentDataFetch(db),
  );

export interface DataRequest {
  /** The function, or the read or write of rows. */
  name: string;
  args: unknown;
  headers: Headers;
  keepalive: boolean;
}

export interface DataAnswer {
  status?: number;
  body?: unknown;
}

/** `answer` gives what the API says to each request (200 with `null` when it says nothing); it may throw. */
export function answeredClient(
  answer: (request: DataRequest) => DataAnswer | undefined = () => undefined,
  signedIn = true,
) {
  const requests: DataRequest[] = [];
  const fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const request: DataRequest = {
      name: (input as string).slice(`${API_PREFIX}/rpc/`.length),
      args: JSON.parse(init.body as string) as unknown,
      headers: new Headers(init.headers),
      keepalive: !!init.keepalive,
    };
    requests.push(request);
    const { status = 200, body = null } = answer(request) ?? {};
    return new Response(JSON.stringify(body), { status });
  };
  const session = signedIn ? { token: 'token', user: { id: 'user-1' } } : null;
  return {
    client: createStudentData(
      sessionOf(() => session),
      fetch,
    ),
    requests,
  };
}

/** A refusal of the database as the API passes it on. */
export const refusal = (code: string, message: string, details: string | null = null) => ({
  status: 400,
  body: { error: 'data_refused', code, message, details, hint: null },
});
