// What a student hears of each failure of the database (the rows and functions themselves, in the contract test).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Person } from '@qv/db/postgrest';
import { tokenOf } from '../../../test/studentDataApp';
import { postgresStudentData } from '../studentData';

const ME = { token: tokenOf({ sub: 'u', email: 'ana@ug.uchile.cl' } as Person) };

const failing = (failure: object) => {
  const fail = () => Promise.reject(Object.assign(new Error('secret of the server'), failure));
  return postgresStudentData({ read: fail, call: fail });
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('a change of no rows asks nothing of the database', async () => {
  const answer = await failing({}).rows(ME, 'save_deck_activations', { decks: [] });
  expect(answer).toEqual({ ok: true, body: 'null' });
});

describe('a failure of the database', () => {
  it.each([
    ['P0001', 400],
    ['22023', 400],
    ['28000', 403],
    ['42501', 403],
    ['42883', 404],
    ['PGRST202', 404],
    ['23505', 409],
    ['23503', 409],
  ])('%s is a refusal, %i, with its words', async (code, status) => {
    expect(await failing({ code, detail: 'd', hint: 'h' }).call(ME, 'is_admin', {})).toEqual({
      ok: false,
      status,
      error: { code, message: 'secret of the server', details: 'd', hint: 'h' },
    });
  });

  it('a connection that broke is «later», though its code looks like one of Postgres', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const answer = await failing({ code: 'EPIPE', syscall: 'write' }).call(ME, 'is_admin', {});
    expect(answer).toMatchObject({ ok: false, status: 503 });
  });

  it.each([
    ['57014', 500],
    ['53300', 503],
    ['08006', 503],
    ['ECONNREFUSED', 503],
    [undefined, 503],
  ])('%s is the server’s, %i: logged, and nothing of it said', async (code, status) => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const answer = await failing({ code }).rows(ME, 'read_cards', {});
    expect(answer).toMatchObject({ ok: false, status });
    expect(JSON.stringify(answer)).not.toContain('secret');
    expect(logged).toHaveBeenCalledOnce();
  });
});
