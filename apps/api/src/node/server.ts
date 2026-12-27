// The process that runs on the API's machine: `/up` for whoever puts a version in service, and the API for the rest.
import { basename } from 'node:path';
import type { Server } from 'node:http';
import { getRequestListener } from '@hono/node-server';
import { createServer } from 'node:http';

type Fetch = (request: Request, env: object, context: Background) => Response | Promise<Response>;

/** What Hono's `executionCtx` gives: here a process that goes on, so the work only has to say when it fails. */
interface Background {
  waitUntil(work: Promise<unknown>): void;
  passThroughOnException(): void;
  props: unknown;
}
const background: Background = {
  waitUntil(work) {
    work.catch((e: unknown) => {
      console.error(e);
    });
  },
  passThroughOnException: () => undefined,
  props: undefined,
};

/** The version's name is its folder's. */
export const versionOf = (folder: string) => basename(folder);

export function apiServer(fetch: Fetch, version: string): Server {
  const listener = getRequestListener((request) => fetch(request, {}, background), {
    overrideGlobalObjects: false,
  });
  const server = createServer((req, res) => {
    const path = req.url!.split('?')[0];
    // The process alone, without waking the database: what a new version and the watch wait for.
    if (path === '/up' || path === '/api/up') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, release: version }));
      return;
    }
    void listener(req, res);
  });
  // Longer than CloudFront keeps a connection, so that it never reuses one that this side has just closed.
  server.keepAliveTimeout = 65_000;
  return server;
}

/** A newer version took its place: it finishes what it was answering, runs `last` and ends. */
export function stopOn(server: Server, last: () => Promise<void>, exit: () => void) {
  let stopping = false;
  return () => {
    // The system's signal comes twice, its own and the first process's, and a second close would not wait.
    if (stopping) return;
    stopping = true;
    server.close(() => {
      void last().finally(exit);
    });
    server.closeIdleConnections();
  };
}
