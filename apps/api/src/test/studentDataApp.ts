// The API's `/api/rpc` over a users' database in PGlite, for the web's tests: the same route and SQL as on AWS.
import type { PGlite } from '@qv/db/testing';
import type { Person } from '@qv/db/postgrest';
import { decodeJwt } from 'jose';
import { databaseOf } from '../adapters/postgres/call';
import { postgresStudentData } from '../adapters/postgres/studentData';
import { createApp } from '../app';
import type { AppOptions } from '../dependencies';
import { connectionsTo } from './connections';

const part = (value: object) =>
  btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

/** A session token of `who`, which only this app takes. */
export const tokenOf = (who: Person) =>
  `${part({ alg: 'none' })}.${part({ ...who, role: 'authenticated' })}.x`;

/** A `fetch` to that API. */
export function studentDataFetch(db: PGlite) {
  const app = createApp({
    verifier: {
      verify: async (token) => {
        const { sub, email } = decodeJwt<{ email: string }>(token);
        return { id: sub!, email };
      },
    },
    studentData: postgresStudentData(databaseOf(connectionsTo(db).connections)),
  } as AppOptions);
  return async (input: RequestInfo | URL, init?: RequestInit) =>
    app.request(new Request(new URL(input as string, 'https://site.example.test'), init));
}
