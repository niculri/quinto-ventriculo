// `POST /api/rpc/:name`: who may ask, what is asked and how a refusal goes out.
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app';
import type { AppOptions } from '../../dependencies';
import type { StudentAnswer, StudentData } from '../../ports/studentData';

const ANA = { id: 'u1', email: 'ana@ug.uchile.cl' };

function site(answer: StudentAnswer = { ok: true, body: '[]' }, given = true) {
  const data = {
    call: vi.fn<StudentData['call']>(async () => answer),
    rows: vi.fn(async () => answer),
  };
  const app = createApp({
    verifier: { verify: async (token: string) => (token === 'ana' ? ANA : null) },
    // Asked by none of these requests: the terms may not be accepted yet.
    access: { check: () => Promise.reject(new Error('not asked')) },
    ...(given ? { studentData: data } : {}),
  } as unknown as AppOptions);
  const ask = (name: string, body = '{}', headers: Record<string, string> = {}) =>
    app.request(`/api/rpc/${name}`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ana', ...headers },
      body,
    });
  return { data, ask };
}

describe('POST /api/rpc/:name', () => {
  it('a function goes with its arguments and the session, and its answer as it comes', async () => {
    const { data, ask } = site({ ok: true, body: new Response('{"a": 1}').body! });
    const r = await ask('resume_account', '{"terms_version":"1"}', { 'X-Card-Sync': '12' });
    expect([r.status, r.headers.get('Cache-Control'), await r.text()]).toEqual([
      200,
      'no-store',
      '{"a": 1}',
    ]);
    expect(data.call).toHaveBeenCalledWith({ token: 'ana', cardSync: '12' }, 'resume_account', {
      terms_version: '1',
    });
  });

  it('a read or write of rows goes with what its contract takes, and nothing else', async () => {
    const { data, ask } = site();
    await ask('delete_deck_setting', '{"deck_id":"1","user_id":"other"}', { 'X-Card-Sync': 'x' });
    expect(data.rows).toHaveBeenCalledWith({ token: 'ana' }, 'delete_deck_setting', {
      deck_id: '1',
    });
  });

  it('without a session, 401', async () => {
    const { data, ask } = site();
    expect((await ask('is_admin', '{}', { Authorization: 'Bearer other' })).status).toBe(401);
    expect(data.call).not.toHaveBeenCalled();
  });

  it('a function that is not on the list does not exist, and arguments it cannot take are refused', async () => {
    const { data, ask } = site();
    for (const name of ['access_status', 'purge_deleted_accounts', 'constructor']) {
      expect((await ask(name)).status, name).toBe(404);
    }
    for (const [name, body] of [
      ['is_admin', 'not json'],
      ['is_admin', '[1]'],
      ['is_admin', '{"a; drop table":1}'],
      ['delete_preset', '{"id":"not-a-uuid"}'],
    ] as const) {
      const r = await ask(name, body);
      expect([r.status, (await r.json<{ error: string }>()).error], body).toEqual([
        400,
        'invalid_data_request',
      ]);
    }
    expect(data.call).not.toHaveBeenCalled();
    expect(data.rows).not.toHaveBeenCalled();
  });

  it('more than 5 MB is too much at once', async () => {
    const { ask } = site();
    const r = await ask('forget_cards', JSON.stringify({ cards: 'x'.repeat(5 * 1024 * 1024) }));
    expect(r.status).toBe(413);
  });

  it('a refusal goes out with its words; a failure of the server, as «later»', async () => {
    const error = { code: 'P0001', message: 'card_changed', details: null };
    const refused = await site({ ok: false, status: 400, error }).ask('record_review');
    expect([refused.status, await refused.json()]).toEqual([
      400,
      { error: 'data_refused', ...error },
    ]);
    const down = site(undefined, false);
    for (const name of ['is_admin', 'read_cards']) {
      const r = await down.ask(name);
      expect([r.status, (await r.json<{ error: string }>()).error]).toEqual([
        503,
        'data_unavailable',
      ]);
    }
  });
});
