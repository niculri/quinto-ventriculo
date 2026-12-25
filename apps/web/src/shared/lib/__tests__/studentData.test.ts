// Tests the client of the student's data: which token each request carries, what leaves as the page closes, and how
// every way it can fail comes back without throwing.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answeredClient, refusal } from '../../../test/studentData';
import { createStudentData } from '../studentData';

type Session = { token: string | null; user: { id: string } } | null;
const sessionWith = (token: string | null, id = 'u1') => ({ token, user: { id } });

/** `current` is what the session service gives when asked; `announce`, what it tells its subscribers. */
function sessionService(current: Session = sessionWith('current')) {
  let listener: (s: Session) => void = () => undefined;
  return {
    current: vi.fn(async () => current),
    subscribe: (onChange: (s: Session) => void) => {
      listener = onChange;
      return () => undefined;
    },
    announce: (s: Session) => listener(s),
  };
}

const answering = (response: () => Response = () => Response.json(null)) =>
  vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => response());

const sentTo = (fetch: ReturnType<typeof answering>) => {
  const [url, init] = fetch.mock.calls[0]!;
  return { url, init: init!, headers: init!.headers as Record<string, string> };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a request', () => {
  it('posts its arguments to /api/rpc/<name> with the token of the current session', async () => {
    const fetch = answering(() => Response.json(true));
    const session = sessionService();
    const client = createStudentData(session, fetch);
    session.announce(sessionWith('announced'));
    expect(await client.call('is_admin')).toEqual({ data: true, error: null, status: 200 });
    const { url, init, headers } = sentTo(fetch);
    expect(url).toBe('/api/rpc/is_admin');
    expect(init).toMatchObject({ method: 'POST', body: '{}' });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init).not.toHaveProperty('keepalive');
    expect(headers).toEqual({
      Authorization: 'Bearer current',
      'Content-Type': 'application/json',
    });
  });

  it('without a token, the session goes in the cookie of the browser', async () => {
    const fetch = answering();
    await createStudentData(sessionService(sessionWith(null)), fetch).call('is_admin');
    expect(sentTo(fetch).headers).toEqual({ 'Content-Type': 'application/json' });
  });

  it('with `keepalive` leaves at once, with the session as last announced', () => {
    const fetch = answering();
    const session = sessionService();
    const client = createStudentData(session, fetch);
    session.announce(sessionWith('announced'));
    void client.call('mark_news_seen', { until: 't' }, { keepalive: true });
    // Nothing was awaited: a page that is closing would not get there.
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(session.current).not.toHaveBeenCalled();
    const { init, headers } = sentTo(fetch);
    expect(init.keepalive).toBe(true);
    expect(init.body).toBe('{"until":"t"}');
    expect(headers.Authorization).toBe('Bearer announced');
  });

  it.each([
    [0, '0'],
    [41, '41'],
    [null, undefined],
    [undefined, undefined],
  ])('with cardSync %s sends X-Card-Sync %s', async (cardSync, header) => {
    const fetch = answering();
    await createStudentData(sessionService(), fetch).call('unbury_cards', undefined, {
      ...(cardSync === undefined ? {} : { cardSync }),
    });
    expect(sentTo(fetch).headers['X-Card-Sync']).toBe(header);
  });

  it.each([false, true])(
    'without a session (keepalive %s) it is a 401 and nothing is sent',
    async (keepalive) => {
      const fetch = answering();
      const client = createStudentData(sessionService(null), fetch);
      expect(await client.call('is_admin', undefined, { keepalive })).toEqual({
        data: null,
        error: { message: 'no session' },
        status: 401,
      });
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('uses the fetch of the page at the time of asking', async () => {
    const client = createStudentData(sessionService());
    const fetch = answering(() => Response.json(['1']));
    vi.stubGlobal('fetch', fetch);
    expect(await client.call('answered_decks')).toMatchObject({ data: ['1'] });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('a file comes as it is, with more time than the rest', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const fetch = answering(() => new Response('{"a": 1}'));
    const client = createStudentData(sessionService(), fetch);
    const reply = await client.file('export_my_data');
    expect(await reply.data!.text()).toBe('{"a": 1}');
    expect(sentTo(fetch).url).toBe('/api/rpc/export_my_data');
    await client.call('is_admin');
    expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([120_000, 20_000]);
  });
});

describe('a failure', () => {
  it('a refusal keeps what the database said, next to the status', async () => {
    const { client } = answeredClient(() => refusal('P0001', 'quota_exceeded', 'changes'));
    expect(await client.call('is_admin')).toEqual({
      data: null,
      error: { code: 'P0001', message: 'quota_exceeded', details: 'changes', hint: null },
      status: 400,
    });
  });

  it.each(['<html>', '{"error":"x"}'])(
    'an answer without a refusal (%s) gives the status as its message',
    async (body) => {
      const fetch = answering(() => new Response(body, { status: 502 }));
      expect(await createStudentData(sessionService(), fetch).call('is_admin')).toEqual({
        data: null,
        error: { message: '502' },
        status: 502,
      });
    },
  );

  it('a request that gets no answer is status 0', async () => {
    const fetch = vi.fn(async () => Promise.reject(new TypeError('offline')));
    expect(await createStudentData(sessionService(), fetch).rows('read_cards', {})).toEqual({
      data: null,
      error: { message: 'TypeError: offline' },
      status: 0,
    });
  });

  it('a session that cannot be read is status 0 too', async () => {
    const session = sessionService();
    session.current.mockRejectedValue(new Error('locked'));
    const fetch = answering();
    expect(await createStudentData(session, fetch).call('is_admin')).toMatchObject({
      error: { message: 'Error: locked' },
      status: 0,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('rows', () => {
  it('come as sent', async () => {
    const rows = [{ seen_until: 't' }];
    const { client, requests } = answeredClient(() => ({ body: rows }));
    expect(await client.rows('read_news_seen', {})).toEqual({
      data: rows,
      error: null,
      status: 200,
    });
    expect(requests.map((r) => [r.name, r.args])).toEqual([['read_news_seen', {}]]);
  });

  it('with an unexpected shape are logged and passed on', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { client } = answeredClient(() => ({ body: [{ other: 1 }] }));
    expect((await client.rows('read_news_seen', {})).data).toEqual([{ other: 1 }]);
    expect(log).toHaveBeenCalledWith(
      'users database (read_news_seen): unexpected shape',
      expect.anything(),
    );
  });
});

describe('whose session it is', () => {
  it('follows what the session announces', () => {
    const session = sessionService();
    const client = createStudentData(session, answering());
    expect(client.user()).toBeNull();
    session.announce(sessionWith('t', 'u1'));
    expect(client.user()).toBe('u1');
    session.announce(sessionWith('t2', 'u2'));
    expect(client.user()).toBe('u2');
    session.announce(null);
    expect(client.user()).toBeNull();
  });
});
