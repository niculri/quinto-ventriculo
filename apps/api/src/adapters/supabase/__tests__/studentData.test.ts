// What the Worker sends to PostgREST for a student's rows and functions, and what it makes of each answer.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StudentAnswer } from '../../../ports/studentData';
import { supabaseStudentData } from '../studentData';

const ME = { token: 'tok' };

function rest(answer: (url: URL) => Response | Promise<Response>) {
  const asked: { method: string; url: URL; headers: Headers; body: unknown }[] = [];
  const data = supabaseStudentData({
    supabaseUrl: 'https://users.example.test//',
    publishableKey: 'publishable',
    fetch: async (input, init) => {
      const url = new URL(input as string);
      asked.push({
        method: init!.method!,
        url,
        headers: new Headers(init!.headers),
        body: init!.body ? (JSON.parse(init!.body as string) as unknown) : undefined,
      });
      return answer(url);
    },
  });
  return { data, asked };
}

const page = (from: number, n: number) =>
  new Response(JSON.stringify(Array.from({ length: n }, (_, i) => ({ deck_id: from + i }))), {
    headers: { 'Content-Range': n ? `${String(from)}-${String(from + n - 1)}/*` : '*/*' },
  });
const text = async (a: StudentAnswer) => (a.ok ? new Response(a.body).text() : a);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a request', () => {
  it('goes with the student’s token, the project’s key and the card sync', async () => {
    const { data, asked } = rest(() => new Response(null, { status: 204 }));
    expect(await data.call({ ...ME, cardSync: '7' }, 'set_flag', { flag: 1 })).toEqual({
      ok: true,
      body: 'null',
    });
    const [sent] = asked;
    expect([sent!.method, sent!.url.href]).toEqual([
      'POST',
      'https://users.example.test/rest/v1/rpc/set_flag',
    ]);
    expect(sent!.body).toEqual({ flag: 1 });
    expect(Object.fromEntries(sent!.headers)).toMatchObject({
      apikey: 'publishable',
      authorization: 'Bearer tok',
      'x-card-sync': '7',
    });
  });

  it('a read says its columns, conditions, order and limit', async () => {
    const { data, asked } = rest(() => page(0, 0));
    await data.rows(ME, 'read_open_rounds', { limit: 5 });
    expect(Object.fromEntries(asked[0]!.url.searchParams)).toEqual({
      select: 'quiz_id,section_id,answered,question_count,updated_at',
      status: 'eq.active',
      answered: 'gt.0',
      order: 'updated_at.desc',
      limit: '5',
    });
    expect(asked[0]!.headers.has('x-card-sync')).toBe(false);
  });

  it('a list without a limit comes in pages, put together', async () => {
    const { data, asked } = rest((url) => {
      const from = Number(url.searchParams.get('offset'));
      return page(from, from < 2000 ? 1000 : 3);
    });
    const rows = JSON.parse((await text(await data.call(ME, 'answered_decks', {}))) as string) as {
      deck_id: number;
    }[];
    expect(rows.map((r) => r.deck_id)).toEqual(Array.from({ length: 2003 }, (_, i) => i));
    expect(asked.map((a) => a.url.searchParams.get('offset'))).toEqual(['0', '1000', '2000']);
    expect(asked[0]!.url.searchParams.get('order')).toBe('deck_id');
    // One that does not say how many it brought is the last.
    const silent = rest(() => new Response('[{"deck_id":1}]'));
    expect(await text(await silent.data.rows(ME, 'read_cards', {}))).toBe('[{"deck_id":1}]');
    expect(silent.asked).toHaveLength(1);
    // Exactly a page: the next one is empty.
    const full = rest((url) => page(0, url.searchParams.get('offset') === '0' ? 1000 : 0));
    const all = (await text(await full.data.rows(ME, 'read_cards', {}))) as string;
    expect(JSON.parse(all)).toHaveLength(1000);
  });
});

describe('an answer that is not the rows', () => {
  it('a refusal keeps its status and words, also in the middle of the pages', async () => {
    const refusal = { code: '42501', message: 'not_allowed', details: null, hint: null };
    const { data } = rest(() => Response.json(refusal, { status: 403 }));
    const refused = { ok: false, status: 403, error: refusal };
    expect(await data.call(ME, 'is_admin', {})).toEqual(refused);
    expect(await data.rows(ME, 'read_cards', {})).toEqual(refused);
    expect(await data.rows(ME, 'delete_deck_setting', { deck_id: '1' })).toEqual(refused);
  });

  it('a page that is not PostgREST’s, or none at all, is «later»', async () => {
    const down = rest(() => new Response('<html>', { status: 522 }));
    expect(await down.data.call(ME, 'is_admin', {})).toEqual({
      ok: false,
      status: 503,
      error: { message: '522' },
    });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const lost = rest(() => Promise.reject(new TypeError('network')));
    for (const answer of [
      await lost.data.call(ME, 'is_admin', {}),
      await lost.data.rows(ME, 'read_cards', {}),
      await lost.data.rows(ME, 'delete_deck_setting', { deck_id: '1' }),
    ]) {
      expect(answer).toMatchObject({ ok: false, status: 503 });
    }
    expect(logged).toHaveBeenCalledTimes(3);
  });

  it('asks with the global fetch when it is given none', async () => {
    vi.stubGlobal('fetch', async () => new Response('true'));
    const data = supabaseStudentData({ supabaseUrl: 'https://x.test', publishableKey: 'k' });
    expect(await text(await data.call(ME, 'is_admin', {}))).toBe('true');
  });
});
