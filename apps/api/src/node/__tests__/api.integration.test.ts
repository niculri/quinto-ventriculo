// The API as it runs on the machine, by HTTP and with both databases (PGlite), and how its process starts and stops.
import { mkdtempSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { S3Client } from '@aws-sdk/client-s3';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { OWNER_EMAIL, createDatabase } from '@qv/db/testing';
import type { PGlite } from '@qv/db/testing';
import { LEGAL_VERSIONS } from '@qv/schema';
import type { SessionUser } from '@qv/schema/http';
import { connectionsTo } from '../../test/connections';
import { piecesDatabase } from '../../test/pieces';
import { signedSessions } from '../../adapters/signed/session';
import { demoServers } from '../../adapters/memory/servers';
import { awsApi, cloudFrontAddress } from '../api';
import { poolFrom, required } from '../environment';
import { start } from '../main';
import { apiServer, stopOn, versionOf } from '../server';

const SECRET = 'only-for-the-tests-0123456789abcdef';
const OWNER = '00000000-0000-4000-8000-0000000000a1';
const SESSION = '00000000-0000-4000-8000-0000000000b1';

let users: PGlite;
let server: Server;
let base: string;

const listening = (s: Server) =>
  new Promise<string>((resolve) => {
    s.listen(0, '127.0.0.1', () => {
      resolve(`http://127.0.0.1:${String((s.address() as AddressInfo).port)}`);
    });
  });

beforeAll(async () => {
  const content = await piecesDatabase();
  await content.exec(`insert into semesters values (1, 'Primer semestre')`);
  users = await createDatabase('users');
  await users.query('insert into auth.users (id, email) values ($1, $2)', [OWNER, OWNER_EMAIL]);
  await users.query('insert into auth.sessions (id, user_id) values ($1, $2)', [SESSION, OWNER]);
  await users.query(
    'insert into public.legal_acceptances (user_id, terms_version, privacy_version) values ($1, $2, $3)',
    [OWNER, LEGAL_VERSIONS.terms.version, LEGAL_VERSIONS.privacy.version],
  );
  const { app } = awsApi({
    content: connectionsTo(content).connections,
    users: connectionsTo(users).connections,
    s3: { send: () => Promise.resolve({}) } as unknown as S3Client,
    mediaBucket: 'photos',
    mediaSecret: SECRET,
    version: 'v1',
    origin: 'https://sitio.test',
    sessionSecret: SECRET,
    googleClientId: 'site',
    importKey: 'clave',
    serverMetrics: demoServers(),
  });
  server = apiServer((request, env, context) => app.fetch(request, env, context), 'v1');
  base = await listening(server);
});

afterAll(() => {
  server.close();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const session = () =>
  signedSessions(SECRET).issue({
    id: SESSION,
    user: { id: OWNER, email: OWNER_EMAIL } as SessionUser,
  });

describe('the API on the machine', () => {
  it('says it is up without its database', async () => {
    for (const path of ['/up', '/api/up?x']) {
      expect(await (await fetch(base + path)).json()).toEqual({ ok: true, release: 'v1' });
    }
    expect((await fetch(`${base}/api/catalog`)).status).toBe(401);
  });

  it('gives the catalog to the student, kept for the next one', async () => {
    const headers = { Authorization: `Bearer ${await session()}` };
    const first = await fetch(`${base}/api/catalog`, { headers });
    expect(await first.json()).toMatchObject({ semesters: [{ number: 1 }] });
    await vi.waitFor(async () => {
      const second = await fetch(`${base}/api/catalog`, { headers });
      expect(second.headers.get('X-QV-Cache')).toBe('hit');
      expect(second.headers.get('Content-Encoding')).toBe('gzip');
      expect(await second.json()).toMatchObject({ semesters: [{ number: 1 }] });
    });
  });

  it('is well when the two databases and the photos answer', async () => {
    expect(await (await fetch(`${base}/api/health/deep`)).json()).toEqual({
      ok: true,
      checks: { content: 'ok', media: 'ok', users: 'ok' },
    });
  });

  it('takes the importer’s pieces with its key alone', async () => {
    const send = (key: string) =>
      fetch(`${base}/api/import/items/note%3AAP-F-1/versions`, {
        ...{ method: 'POST', body: '{', headers: { 'X-QV-Import-Key': key } },
      });
    expect((await send('clave')).status).toBe(422);
    expect((await send('otra')).status).toBe(404);
    const plates = await fetch(`${base}/api/import/plates`, {
      method: 'POST',
      headers: { 'X-QV-Import-Key': 'clave', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fn: 'plate_import_state', args: {} }),
    });
    expect(plates.status).toBe(200);
  });

  it('takes the browsers’ errors from the site alone', async () => {
    const send = (Origin: string) =>
      fetch(`${base}/api/client-error`, { method: 'POST', body: '{', headers: { Origin } });
    expect((await send('https://sitio.test')).status).toBe(400);
    expect((await send('https://otro.test')).status).toBe(403);
  });
});

describe('cloudFrontAddress', () => {
  it.each([
    ['203.0.113.7:4711', '203.0.113.7'],
    ['2001:db8:0:0:0:0:0:1:4711', '2001:db8:0:0:0:0:0:1'],
    [undefined, undefined],
  ])('%s', (sent, address) => {
    const header = vi.fn(() => sent);
    expect(cloudFrontAddress(header)).toBe(address);
    expect(header).toHaveBeenCalledWith('CloudFront-Viewer-Address');
  });
});

describe('the process', () => {
  it('logs what fails after the answer', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = apiServer((_, __, context) => {
      context.waitUntil(Promise.reject(new Error('later')));
      context.passThroughOnException();
      return new Response('ok');
    }, 'v1');
    expect(await (await fetch(await listening(s))).text()).toBe('ok');
    await vi.waitFor(() => {
      expect(logged).toHaveBeenCalledTimes(1);
    });
    s.close();
  });

  it('finishes what it was answering, writes what waits and ends', async () => {
    const steps: string[] = [];
    let answer: (r: Response) => void = () => undefined;
    const s = apiServer(() => new Promise((resolve) => (answer = resolve)), 'v1');
    const asked = fetch(await listening(s), { headers: { Connection: 'close' } });
    await vi.waitFor(() => {
      expect(answer.length).toBe(1);
    });
    const ended = new Promise<void>((resolve) => {
      const last = () => {
        steps.push('last');
        return Promise.resolve();
      };
      const stop = stopOn(s, last, () => {
        steps.push('exit');
        resolve();
      });
      stop();
      stop();
    });
    await new Promise((resolve) => setImmediate(resolve));
    expect(steps).toEqual([]);
    answer(new Response('done'));
    expect(await (await asked).text()).toBe('done');
    await ended;
    expect(steps).toEqual(['last', 'exit']);
  });

  it('starts from its environment and its folder', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'v2-'));
    writeFileSync(join(folder, 'rds-ca.pem'), 'not a real one');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const exit = vi.fn();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const env = {
      ...{ DB_HOST: 'db.test', AWS_REGION: 'sa-west-1', MEDIA_BUCKET: 'photos', PORT: '0' },
      ...{ MEDIA_SECRET: SECRET, SITE_ORIGIN: 'https://sitio.test', GOOGLE_CLIENT_ID: 'site' },
      SESSION_SECRET: SECRET,
    } as unknown as NodeJS.ProcessEnv;
    const running = start(env, folder, exit);
    await new Promise((resolve) => running.server.once('listening', resolve));
    const { port } = running.server.address() as AddressInfo;
    const get = (path: string) =>
      fetch(`http://127.0.0.1:${String(port)}${path}`, { headers: { Connection: 'close' } });
    expect(await (await get('/up')).json()).toEqual({ ok: true, release: versionOf(folder) });
    // Nobody measures it, so there is no traffic to leave in a database when it ends.
    expect(await (await get('/api/health')).json()).toMatchObject({ ok: true });
    await vi.advanceTimersByTimeAsync(5000);
    running.stop();
    await vi.waitFor(() => {
      expect(exit).toHaveBeenCalledTimes(1);
    });
    vi.useRealTimers();
    const other = start(
      {
        ...env,
        IMPORT_KEY: 'clave',
        METRICS: 'QV/test',
        INSTANCE_ID: 'i-1',
        DISTRIBUTION_ID: 'D1',
      },
      folder,
      exit,
    );
    other.server.close();
    other.stop();
    await vi.waitFor(() => {
      expect(exit).toHaveBeenCalledTimes(2);
    });
    expect(() => required({}, 'DB_HOST')).toThrow('DB_HOST is missing');
  });

  it('enters Aurora with a token, and outlives a connection that breaks', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'v3-'));
    writeFileSync(join(folder, 'rds-ca.pem'), 'not a real one');
    vi.stubEnv('AWS_ACCESS_KEY_ID', 'test');
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'test');
    const pool = poolFrom({ DB_HOST: 'db.test', AWS_REGION: 'sa-west-1' }, folder, 'qv_users', 2);
    const token = await (pool.options.password as () => Promise<string>)();
    expect(token).toMatch(/^db\.test:5432\/\?Action=connect&DBUser=qv_api/);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    pool.emit('error', new Error('gone'), {});
    expect(logged).toHaveBeenCalledWith('database connection:', 'gone');
    await pool.end();
    vi.unstubAllEnvs();
  });
});
