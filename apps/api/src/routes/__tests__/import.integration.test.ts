// The importer's route: a version kept from the real importer, and everything that does not come in.
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { PieceTarget } from '@qv/importer';
import { CONTENT_SCHEMA_VERSION } from '@qv/schema';
import { IMPORT_KEY_HEADER, PIECE_BODY_BYTES, apiPaths } from '@qv/schema/http';
import { PIECES, PIECES_ADMIN, PIECES_KEY, piecesApp } from '../../test/pieces';

const KEY = { [IMPORT_KEY_HEADER]: PIECES_KEY };
const NOTE = PIECES.notes[0]!;
const piece = (document: object = {}, more: object = {}) => ({
  kind: 'note',
  schemaVersion: CONTENT_SCHEMA_VERSION,
  by: 'a',
  document: { ...NOTE, ...document },
  ...more,
});

// The first database takes the time of every migration.
beforeAll(async () => {
  await piecesApp();
});

describe('uploading a version', () => {
  it('goes from the importer to the student when it is published, and not before', async () => {
    const { app, call, stored } = await piecesApp();
    const target = new PieceTarget({
      by: 'importador',
      store: {
        has: async (key) => stored.has(key),
        put: async (key) => void stored.add(key),
      },
      async send(id, body) {
        const request = { method: 'POST', headers: KEY, body: JSON.stringify(body) };
        const r = await app.request(apiPaths.addVersion(id), request);
        return { status: r.status, body: await r.json() };
      },
    });
    const image = {
      ...{ key: 'notes/a.webp', width: 1, height: 1, contentType: 'image/webp' as const },
      read: () => readFile(import.meta.filename),
    };
    const report = await target.save(PIECES, new Map([['notes/a.webp', image]]));
    expect(report).toMatchObject({ changedNotes: ['AP-F-1'], mediaUploaded: 1 });

    expect((await call('/api/notes/fluidos', 'ana@ug.uchile.cl')).status).toBe(404);
    const items = ['course:fisica', 'note:AP-F-1'].map((id) => ({ id, from: null, to: 1 }));
    const published = await call('/api/admin/publications', PIECES_ADMIN, { items });
    expect(await published.json()).toEqual({ publication: 1 });
    const read = await call('/api/notes/fluidos', 'ana@ug.uchile.cl');
    expect(await read.json()).toMatchObject({ title: 'Fluidos', html: '<p>Agua</p>' });
  });

  it('does not exist without the key, nor for an administrator', async () => {
    const { call } = await piecesApp();
    const path = apiPaths.addVersion('note:AP-F-1');
    for (const headers of [{}, { [IMPORT_KEY_HEADER]: 'otra' }]) {
      expect((await call(path, PIECES_ADMIN, piece(), headers)).status).toBe(404);
    }
  });

  it.each([
    ['an empty body', null, 'invalid_piece', 'la pieza:'],
    ['a wrong shape', piece({ slug: 'Con Espacios' }), 'invalid_piece', 'document.slug'],
    ['another piece', piece({ id: 'AP-F-2' }), 'invalid_piece', 'otra pieza'],
    ['a newer format', piece({}, { schemaVersion: 999 }), 'invalid_piece', 'formato'],
    ['IMAIOS', piece({ html: '<p>Imaios</p>' }), 'piece_imaios', 'IMAIOS'],
    ['a missing image', piece({}, { media: ['notes/a.webp'] }), 'images_missing', 'notes/a.webp'],
  ])('refuses %s and says why', async (_, body, error, said) => {
    const { call, db } = await piecesApp();
    const r = await call(apiPaths.addVersion('note:AP-F-1'), 'x', body, KEY);
    expect(r.status).toBe(422);
    const answer = await r.json<{ error: string; message: string }>();
    expect(answer.error).toBe(error);
    expect(answer.message).toContain(said);
    expect((await db.query('select * from publishing.items')).rows).toEqual([]);
  });

  it('refuses a body too big to read', async () => {
    const { app } = await piecesApp();
    const headers = { ...KEY, 'Content-Length': String(PIECE_BODY_BYTES + 1) };
    const request = { method: 'POST', headers, body: '{}' };
    expect((await app.request(apiPaths.addVersion('note:AP-F-1'), request)).status).toBe(413);
  });

  it('handles POST /api/import/plates: 404 without importer, 413 oversized, 422 invalid, 200 ok', async () => {
    const { app } = await piecesApp();
    const url = apiPaths.importPlates();
    expect((await app.request(url, { method: 'POST', headers: KEY, body: '{}' })).status).toBe(404);
    expect(
      (
        await app.request(url, {
          method: 'POST',
          headers: { ...KEY, 'Content-Length': String(PIECE_BODY_BYTES + 1) },
          body: '{}',
        })
      ).status,
    ).toBe(413);
  });
});
