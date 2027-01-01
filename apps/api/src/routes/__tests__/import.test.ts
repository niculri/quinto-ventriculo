// Unit tests for POST /api/import/plates and auto-closing open reports on publish.
import { describe, expect, it, vi } from 'vitest';
import { IMPORT_KEY_HEADER, apiPaths } from '@qv/schema/http';
import { createApp } from '../../app';
import { memoryRepository } from '../../adapters/memory/content';
import { NO_PUBLISHING } from '../../ports/publishing';
import { MediaSigner } from '../../services/mediaSigner';

const AUTH = { Authorization: 'Bearer admin-tok' };
const KEY = { [IMPORT_KEY_HEADER]: 'secret-import-key' };
const EMPTY = {
  semesters: [],
  courses: [],
  assessments: [],
  notes: [],
  ankiNoteTypes: [],
  ankiPresets: [],
  ankiDecks: [],
  ankiNotes: [],
  quizzes: [],
};

describe('POST /api/import/plates and auto-resolve reports on publish', () => {
  it('forwards valid plate RPCs, clears contentVersion on prune/index, and rejects invalid payloads', async () => {
    const called: [string, Record<string, unknown>][] = [];
    const current = vi.fn(async () => 'v1');
    const app = createApp({
      verifier: { verify: async () => null },
      repository: memoryRepository(EMPTY),
      media: { get: async () => null },
      signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
      importKey: 'secret-import-key',
      contentVersion: { current },
      platesImporter: {
        call: async (fn, args) => {
          called.push([fn, args]);
          return { ok: true };
        },
      },
    });

    const url = apiPaths.importPlates();
    expect(
      (await app.request(url, { method: 'POST', headers: KEY, body: '{"fn":"nope","args":{}}' }))
        .status,
    ).toBe(422);
    expect((await app.request(url, { method: 'POST', headers: KEY, body: '{' })).status).toBe(422);

    const r1 = await app.request(url, {
      method: 'POST',
      headers: KEY,
      body: JSON.stringify({ fn: 'plate_import_state', args: {} }),
    });
    expect(r1.status).toBe(200);
    expect(await r1.json()).toEqual({ data: { ok: true } });

    const r2 = await app.request(url, {
      method: 'POST',
      headers: KEY,
      body: JSON.stringify({ fn: 'prune_plates', args: { keep: [] } }),
    });
    expect(r2.status).toBe(200);

    const r3 = await app.request(url, {
      method: 'POST',
      headers: KEY,
      body: JSON.stringify({ fn: 'index_plate_terms', args: { book_id: 'netter' } }),
    });
    expect(r3.status).toBe(200);
    expect(called.map(([fn]) => fn)).toEqual([
      'plate_import_state',
      'prune_plates',
      'index_plate_terms',
    ]);
  });

  it('auto-resolves open reports for published pieces and swallows resolver errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const resolved: string[][] = [];
    let fail = false;
    const app = createApp({
      verifier: {
        verify: async () => ({ id: 'admin-1', email: 'dueno@ug.uchile.cl' }),
      },
      admins: { isAdmin: async () => true },
      repository: memoryRepository(EMPTY),
      media: { get: async () => null },
      signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
      publishing: {
        ...NO_PUBLISHING,
        publish: async () => ({ publication: 1 }),
      },
      reportResolver: {
        resolvePublished: async (ids) => {
          if (fail) throw new Error('users db down');
          resolved.push([...ids]);
          return ids.length;
        },
      },
    });

    const body = JSON.stringify({
      items: [
        { id: 'note:apunte-1', from: 1, to: 2 },
        { id: 'note:retirado', from: 1, to: null },
      ],
      reason: 'corrección',
    });
    expect(
      (await app.request(apiPaths.publish(), { method: 'POST', headers: AUTH, body })).status,
    ).toBe(200);
    expect(resolved).toEqual([['note:apunte-1']]);

    fail = true;
    expect(
      (await app.request(apiPaths.publish(), { method: 'POST', headers: AUTH, body })).status,
    ).toBe(200);

    const withdrawOnly = JSON.stringify({
      items: [{ id: 'note:retirado', from: 1, to: null }],
      reason: 'retiro',
    });
    expect(
      (await app.request(apiPaths.publish(), { method: 'POST', headers: AUTH, body: withdrawOnly }))
        .status,
    ).toBe(200);
  });
});
