// The site's own login by HTTP over the users' database (PGlite), with a Google of its own that signs the ID tokens.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OWNER_EMAIL, createDatabase } from '@qv/db/testing';
import type { PGlite } from '@qv/db/testing';
import { SessionAnswer } from '@qv/schema/http';
import { googleIdentity } from '../../adapters/google/identity';
import { postgresAccounts } from '../../adapters/postgres/accounts';
import { databaseOf } from '../../adapters/postgres/call';
import { postgresStudentData } from '../../adapters/postgres/studentData';
import { signedSessions } from '../../adapters/signed/session';
import { createApp } from '../../app';
import type { AppOptions } from '../../dependencies';
import { connectionsTo } from '../../test/connections';

const SITE = 'https://sitio.test';
const CLIENT = 'site.apps.googleusercontent.com';
const FRIEND = 'invitado@ug.uchile.cl';
const NONCE = 'a-nonce-of-the-browser';
const MIGRATION = join(
  import.meta.dirname,
  '../../../../../db/users/aws/20261225180000_sign_in.sql',
);

type Claims = Record<string, unknown>;
let db: PGlite;
let app: ReturnType<typeof createApp>;
let idToken: (claims?: Claims, audience?: string) => Promise<string>;
const tokens = signedSessions('only-for-the-tests-0123456789abcdef');

async function sha256(text: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

beforeAll(async () => {
  db = await createDatabase('users');
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: 'RS256' }] });
  idToken = async (claims = {}, audience = CLIENT) =>
    new SignJWT({
      ...{ email: FRIEND, email_verified: true, name: 'Ana', picture: 'https://foto.test/a' },
      ...{ nonce: await sha256(NONCE), ...claims },
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setSubject(typeof claims.sub === 'string' ? claims.sub : 'google-1')
      .setIssuer('https://accounts.google.com')
      .setAudience(audience)
      .setExpirationTime('1h')
      .sign(privateKey);
  const users = databaseOf(connectionsTo(db).connections);
  app = createApp({
    verifier: tokens,
    signIn: { google: googleIdentity(CLIENT, keys), accounts: postgresAccounts(users), tokens },
    studentData: postgresStudentData(users),
    origin: SITE,
  } as Partial<AppOptions> as AppOptions);
});

beforeEach(async () => {
  await db.exec('delete from auth.users; delete from public.blocked_emails');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(`/api/auth/${path}`, {
    method: 'POST',
    body: body instanceof URLSearchParams ? body : JSON.stringify(body),
    headers: { Origin: SITE, ...headers },
  });

/** The cookies an answer leaves, as the browser sends them back; a deleted one is out. */
const cookiesOf = (r: Response) =>
  r.headers
    .getSetCookie()
    .filter((c) => !c.includes('Max-Age=0'))
    .map((c) => c.split(';')[0])
    .join('; ');

const enter = async (claims?: Claims) =>
  post('google/token', { idToken: await idToken(claims), nonce: NONCE });

const whose = async (Cookie: string) => {
  const r = await app.request('/api/auth/session', { headers: { Cookie } });
  const { user } = SessionAnswer.parse(await r.json());
  return { r, user };
};

describe('entering with Google’s button', () => {
  it('makes the account, and the cookie opens it', async () => {
    const entered = await enter();
    expect(entered.status).toBe(200);
    expect(entered.headers.get('Cache-Control')).toBe('no-store');
    const [session, mark] = entered.headers.getSetCookie();
    expect(session).toMatch(
      /^__Host-qv-session=.*Max-Age=7776000; Path=\/; HttpOnly; Secure; SameSite=Lax$/,
    );
    expect(mark).toMatch(/^qv-signed-in=1; Max-Age=7776000; Path=\/; Secure; SameSite=Lax$/);
    const { r, user } = await whose(cookiesOf(entered));
    expect(user).toMatchObject({ email: FRIEND, name: 'Ana', avatar: 'https://foto.test/a' });
    expect(r.headers.getSetCookie()).toEqual([]);
    const { rows } = await db.query('select name from public.profiles');
    expect(rows).toEqual([{ name: 'Ana' }]);
  });

  it('finds the account that came from Supabase, by its address and then by Google’s number', async () => {
    const id = '00000000-0000-4000-8000-0000000000f1';
    await db.query('insert into auth.users (id, email) values ($1, $2)', [id, FRIEND]);
    await enter();
    const again = await enter({ email: 'otro.nombre@ug.uchile.cl' });
    expect(await again.json()).toMatchObject({ user: { id, email: FRIEND } });
    const { rows } = await db.query('select count(*)::int as n from auth.identities');
    expect(rows).toEqual([{ n: 1 }]);
  });

  it.each([
    ['nadie@ug.uchile.cl', 'sign_in_refused'],
    ['alguien@gmail.com', 'sign_in_domain'],
  ])('refuses %s', async (email, error) => {
    const r = await enter({ email });
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ error });
    expect(r.headers.getSetCookie()).toEqual([]);
    expect((await db.query('select 1 from auth.users')).rows).toEqual([]);
  });

  it('takes only a token of Google, for this site, of this attempt and with a verified address', async () => {
    const bad = [
      { idToken: await idToken({}, 'another-site'), nonce: NONCE },
      { idToken: await idToken({ nonce: 'other' }), nonce: NONCE },
      { idToken: await idToken({ email_verified: false }), nonce: NONCE },
      { idToken: await idToken({ email: null }), nonce: NONCE },
      { idToken: 'x', nonce: NONCE },
      { idToken: await idToken() },
    ];
    for (const body of bad) expect((await post('google/token', body)).status).toBe(401);
    const noJson = await app.request('/api/auth/google/token', {
      method: 'POST',
      body: '{',
      headers: { Origin: SITE },
    });
    expect(noJson.status).toBe(401);
  });

  it('an account without a name or a picture enters too', async () => {
    const r = await enter({ name: undefined, picture: undefined });
    expect(await r.json()).toMatchObject({ user: { name: null, avatar: null } });
  });

  it('refuses another site and a body too long', async () => {
    const Origin = 'https://otro.sitio.test';
    expect((await post('google/token', {}, { Origin })).status).toBe(403);
    expect((await post('sign-out', {}, { Origin })).status).toBe(403);
    expect((await post('google/token', { idToken: 'x'.repeat(20_000) })).status).toBe(413);
  });
});

describe('the session', () => {
  it('nobody’s without a cookie, and a made-up one goes away', async () => {
    const { r, user } = await whose('__Host-qv-session=x');
    expect(user).toBeNull();
    expect(r.headers.getSetCookie()).toHaveLength(2);
    expect((await whose('')).user).toBeNull();
  });

  it('moves its end when it is used, once a day', async () => {
    const cookie = cookiesOf(await enter());
    await db.exec(`update auth.sessions set updated_at = now() - interval '2 days'`);
    const { r } = await whose(cookie);
    expect(cookiesOf(r)).toContain('__Host-qv-session=');
    expect((await whose(cookie)).r.headers.getSetCookie()).toEqual([]);
  });

  it('ends when it is not used', async () => {
    const cookie = cookiesOf(await enter());
    await db.exec('update auth.sessions set not_after = now()');
    expect((await whose(cookie)).user).toBeNull();
  });

  it('leaving closes it on every device', async () => {
    const phone = cookiesOf(await enter());
    const r = await post('sign-out', {}, { Cookie: cookiesOf(await enter()) });
    expect(r.status).toBe(204);
    expect(cookiesOf(r)).toBe('');
    expect((await whose(phone)).user).toBeNull();
    expect((await post('sign-out', {})).status).toBe(204);
  });

  it('closed, it no longer reads nor writes anything, nor closes the new one', async () => {
    const old = cookiesOf(await enter());
    const ask = (Cookie: string) =>
      app.request('/api/rpc/is_admin', {
        method: 'POST',
        body: '{}',
        headers: { Cookie, Origin: SITE, 'Content-Type': 'application/json' },
      });
    for (const _ of [1, 2]) expect((await ask(old)).status).toBe(200);
    await post('sign-out', {}, { Cookie: old });
    expect((await ask(old)).status).toBe(401);
    const fresh = cookiesOf(await enter());
    expect((await post('sign-out', {}, { Cookie: old })).status).toBe(204);
    expect((await whose(fresh)).user).toMatchObject({ email: FRIEND });
  });

  it('with the database down, leaving still takes the cookies, and nothing is answered', async () => {
    const Cookie = cookiesOf(await enter());
    await db.exec('alter schema login rename to away');
    try {
      const r = await post('sign-out', {}, { Cookie });
      expect(r.status).toBe(500);
      expect(r.headers.getSetCookie()).toHaveLength(2);
      const asked = await app.request('/api/rpc/is_admin', {
        method: 'POST',
        body: '{}',
        headers: { Cookie, Origin: SITE, 'Content-Type': 'application/json' },
      });
      expect(asked.status).toBe(503);
    } finally {
      await db.exec('alter schema away rename to login');
    }
  });

  it('reads and writes the student’s data, but not in the name of another site', async () => {
    const Cookie = cookiesOf(await enter());
    const ask = (Origin: string) =>
      app.request('/api/rpc/is_admin', {
        method: 'POST',
        body: '{}',
        headers: { Cookie, Origin, 'Content-Type': 'application/json' },
      });
    expect(await (await ask(SITE)).json()).toBe(false);
    expect((await ask('https://staging.sitio.test')).status).toBe(401);
  });
});

describe('entering by redirect', () => {
  async function leaveFor(next: string) {
    const r = await app.request(`/api/auth/google?next=${encodeURIComponent(next)}`);
    const to = new URL(r.headers.get('Location')!);
    return { r, to, Cookie: cookiesOf(r) };
  }
  const back = async (Cookie: string, form: Record<string, string>) =>
    post('google/return', new URLSearchParams(form), {
      Cookie,
      Origin: 'https://accounts.google.com',
      'Content-Type': 'application/x-www-form-urlencoded',
    });

  it('goes to Google and comes back to where the person was going', async () => {
    const { r, to, Cookie } = await leaveFor('/semesters/2?x=1');
    expect(r.status).toBe(302);
    expect(r.headers.getSetCookie()[0]).toMatch(/HttpOnly; Secure; SameSite=None$/);
    expect(Object.fromEntries(to.searchParams)).toMatchObject({
      client_id: CLIENT,
      redirect_uri: `${SITE}/api/auth/google/return`,
      response_mode: 'form_post',
    });
    const { state, nonce } = Object.fromEntries<string>(to.searchParams);
    const done = await back(Cookie, { state: state!, id_token: await idToken({ nonce }) });
    expect(done.status).toBe(303);
    expect(done.headers.get('Location')).toBe('/semesters/2?x=1');
    expect((await whose(cookiesOf(done))).user).toMatchObject({ email: FRIEND });
  });

  it('never goes to another site afterwards', async () => {
    for (const next of ['//otro.test', 'https://otro.test', '/\\otro.test', '/\t/otro.test']) {
      const { to, Cookie } = await leaveFor(next);
      const { state, nonce } = Object.fromEntries<string>(to.searchParams);
      const done = await back(Cookie, { state: state!, id_token: await idToken({ nonce }) });
      expect(done.headers.get('Location')).toBe('/');
    }
  });

  it.each([
    ['nadie@ug.uchile.cl', '/?notice=refused'],
    ['alguien@gmail.com', '/?notice=domain'],
  ])('%s sees why not', async (email, notice) => {
    const { to, Cookie } = await leaveFor('/');
    const { state, nonce } = Object.fromEntries<string>(to.searchParams);
    const done = await back(Cookie, { state: state!, id_token: await idToken({ nonce, email }) });
    expect(done.headers.get('Location')).toBe(notice);
    expect(cookiesOf(done)).toBe('');
  });

  it('refuses an answer to another attempt, a cancelled one and a token that is not Google’s', async () => {
    const { to, Cookie } = await leaveFor('/');
    const state = to.searchParams.get('state')!;
    const answers = [
      await back('', { state, id_token: 'x' }),
      await back('__Host-qv-google=x', { state, id_token: 'x' }),
      await back(Cookie, { state: 'other', id_token: 'x' }),
      await back(Cookie, { state, error: 'access_denied' }),
      await back(Cookie, { state, id_token: 'x' }),
      await app.request('/api/auth/google/return', {
        method: 'POST',
        body: 'broken',
        headers: { Cookie, 'Content-Type': 'multipart/form-data; boundary=x' },
      }),
    ];
    for (const r of answers) expect(r.headers.get('Location')).toBe('/?notice=google');
  });
});

describe('without the site’s own login', () => {
  it('its routes are not there and a cookie says nothing', async () => {
    const supabase = createApp({ verifier: tokens } as Partial<AppOptions> as AppOptions);
    const token = cookiesOf(await enter());
    const get = (path: string) => supabase.request(path, { headers: { Cookie: token } });
    expect((await get('/api/auth/session')).status).toBe(404);
    expect((await get('/api/me')).status).toBe(401);
  });
});

it('the owner enters with the address of the invitation in any case', async () => {
  const r = await enter({ email: OWNER_EMAIL.toUpperCase(), sub: 'google-2' });
  expect(await r.json()).toMatchObject({ user: { email: OWNER_EMAIL } });
});
