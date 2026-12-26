// The site's own login in the browser: over a fake API that keeps one session, with its addresses and schemas.
import { nextTurn } from '@qv/test-setup/wait';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_PREFIX, API_ROUTES } from '@qv/schema/http';
import { noticeCodeForError } from '../../model/notices';
import type { Session } from '../service';
import { siteSessionService } from '../site';

const ANA = {
  id: '00000000-0000-4000-8000-0000000000a1',
  email: 'ana@ug.uchile.cl',
  name: 'Ana',
  avatar: null,
  createdAt: '2026-10-31T13:00:00Z',
  lastSeenAt: '2026-12-25T13:00:00Z',
};
const LUZ = { ...ANA, id: '00000000-0000-4000-8000-0000000000a2', email: 'luz@ug.uchile.cl' };
const NONCE = 'a-nonce-long-enough';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const path = (route: keyof typeof API_ROUTES) => API_PREFIX + API_ROUTES[route].pattern;

type Answer = () => Response | Promise<Response>;
let answers: Record<string, Answer>;
const asked = vi.fn((input: string, _init?: RequestInit) => answers[input]!());
const service = (goTo?: (to: string) => void) =>
  siteSessionService(async (input, init) => asked(input as string, init), goTo);

const signedInCookie = () => {
  document.cookie = 'qv-signed-in=1';
};
const keep = (user: unknown) => localStorage.setItem('qv-user', JSON.stringify(user));

beforeEach(() => {
  asked.mockClear();
  answers = {
    [path('session')]: () => json({ user: ANA }),
    [path('googleToken')]: () => json({ user: ANA }),
    [path('signOut')]: () => new Response(null, { status: 204 }),
  };
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.cookie = 'qv-signed-in=; Max-Age=0; Path=/';
});

describe('whose session it is', () => {
  it('nobody’s, without asking, when there is no cookie', async () => {
    expect(await service().current()).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });

  it('asks when there is a cookie and nobody is kept, and keeps the answer', async () => {
    signedInCookie();
    const s = service();
    const seen: (Session | null)[] = [];
    s.subscribe((x) => seen.push(x));
    const both = await Promise.all([s.current(), s.current()]);
    expect(both).toEqual([
      { token: null, user: ANA },
      { token: null, user: ANA },
    ]);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([{ token: null, user: ANA }]);
    expect(JSON.parse(localStorage.getItem('qv-user')!)).toEqual(ANA);
  });

  it('who was kept is there at once, and leaves if the session is over', async () => {
    keep(ANA);
    answers[path('session')] = () => json({ user: null });
    const s = service();
    const seen: (Session | null)[] = [];
    s.subscribe((x) => seen.push(x));
    expect(seen).toEqual([{ token: null, user: ANA }]);
    expect((await s.current())?.user).toEqual(ANA);
    await vi.waitFor(() => expect(seen.at(-1)).toBeNull());
    expect(localStorage.getItem('qv-user')).toBeNull();
  });

  it('stays when the API does not answer; with nobody kept, it fails and asks again', async () => {
    answers[path('session')] = () => json({}, 503);
    keep(ANA);
    const s = service();
    await s.current();
    expect((await s.current())?.user).toEqual(ANA);
    localStorage.clear();
    signedInCookie();
    const other = service();
    await expect(other.current()).rejects.toThrow('503');
    answers[path('session')] = () => json({ user: ANA });
    expect((await other.current())?.user).toEqual(ANA);
  });

  it('a page left open asks again every ten minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    keep(ANA);
    const s = service();
    await s.current();
    await s.current();
    expect(asked).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 11 * 60_000);
    await s.current();
    expect(asked).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('follows another tab', () => {
    const s = service();
    const seen: (string | undefined)[] = [];
    const stop = s.subscribe((x) => seen.push(x?.user.email));
    const change = (key: string | null) =>
      window.dispatchEvent(new StorageEvent('storage', { key }));
    keep(LUZ);
    change('something');
    change('qv-user');
    localStorage.clear();
    change(null);
    stop();
    keep(ANA);
    change('qv-user');
    expect(seen).toEqual([LUZ.email, undefined]);
  });

  it.each(['{broken', '{"id":"x"}'])('what is kept wrong (%s) is nobody', async (text) => {
    localStorage.setItem('qv-user', text);
    expect(await service().current()).toBeNull();
  });

  it('works with the storage blocked, for this page', async () => {
    for (const m of ['getItem', 'setItem'] as const) {
      vi.spyOn(Storage.prototype, m).mockImplementation(() => {
        throw new Error('blocked');
      });
    }
    const s = service();
    await s.signInWithIdToken('token', NONCE);
    expect((await s.current())?.user).toEqual(ANA);
  });
});

describe('entering and leaving', () => {
  it('sends the ID token of the button', async () => {
    const s = service();
    await s.signInWithIdToken('token', NONCE);
    expect(asked.mock.calls[0]![1]!.body).toBe(JSON.stringify({ idToken: 'token', nonce: NONCE }));
    expect((await s.current())?.user).toEqual(ANA);
  });

  it.each([
    [json({ error: 'sign_in_refused', message: 'no' }, 403), 'refused'],
    [json({ error: 'sign_in_domain', message: 'no' }, 403), 'domain'],
    [json({ error: 'invalid_sign_in', message: 'no' }, 401), 'google'],
    [new Response('<html>', { status: 502 }), 'google'],
  ])('says why it was refused (%#)', async (answer, notice) => {
    answers[path('googleToken')] = () => answer;
    const refused = await service()
      .signInWithIdToken('token', NONCE)
      .catch((e: unknown) => (e as Error).message);
    expect(noticeCodeForError(refused as string)).toBe(notice);
  });

  it('goes to Google by the API, with where to come back to', async () => {
    const goTo = vi.fn();
    await service(goTo).signInWithGoogle('/semesters/2?x=1');
    expect(goTo).toHaveBeenCalledWith('/api/auth/google?next=%2Fsemesters%2F2%3Fx%3D1');
  });

  it('leaves, even without the API, and an answer asked before does not bring the account back', async () => {
    signedInCookie();
    keep(ANA);
    let answer: (r: Response) => void = () => undefined;
    answers[path('session')] = () => new Promise((resolve) => (answer = resolve));
    answers[path('signOut')] = () => Promise.reject(new Error('offline'));
    const s = service();
    await s.current();
    await s.signOut();
    answer(json({ user: ANA }));
    await nextTurn();
    expect(await s.current()).toBeNull();
    expect(document.cookie).not.toContain('qv-signed-in');
    expect(localStorage.getItem('qv-user')).toBeNull();
  });

  it('says again that someone left until the API hears it', async () => {
    keep(ANA);
    answers[path('signOut')] = () => new Response(null, { status: 503 });
    await service().signOut();
    const later = service();
    expect(await later.current()).toBeNull();
    answers[path('signOut')] = () => new Response(null, { status: 204 });
    asked.mockClear();
    expect(await later.current()).toBeNull();
    expect(await later.current()).toBeNull();
    expect(asked.mock.calls.map(([to]) => to)).toEqual([path('signOut')]);
  });

  it('uses the browser’s own fetch and address by default', async () => {
    const fetch = vi.fn(async () => json({ user: ANA }));
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const s = siteSessionService();
    await s.signInWithIdToken('token', NONCE);
    // jsdom does not navigate: it only says so.
    await s.signInWithGoogle('/');
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
