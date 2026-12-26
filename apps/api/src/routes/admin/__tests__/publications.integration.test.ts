// Publishing pieces from the panel: who can, what is refused and with which words.
import { beforeAll, describe, expect, it } from 'vitest';
import { CONTENT_SCHEMA_VERSION } from '@qv/schema';
import { apiPaths, courseDocuments } from '@qv/schema/http';
import type { PieceUpload } from '@qv/schema/http';
import { PIECES, PIECES_ADMIN, piecesApp } from '../../../test/pieces';

const PATH = apiPaths.publish();
const base = { schemaVersion: CONTENT_SCHEMA_VERSION, media: [], by: 'a' };
const COURSE: PieceUpload = { ...base, kind: 'course', document: courseDocuments(PIECES)[0]! };
const NOTE: PieceUpload = { ...base, kind: 'note', document: PIECES.notes[0]! };
const move = (id: string, from: number | null, to: number | null) => ({ id, from, to });

async function withPieces() {
  const site = await piecesApp();
  await site.publishing.add(COURSE);
  await site.publishing.add(NOTE);
  return site;
}

// The first database takes the time of every migration.
beforeAll(async () => {
  await piecesApp();
});

describe('publishing pieces', () => {
  it('is only for administrators', async () => {
    const { call } = await withPieces();
    const items = [move('course:fisica', null, 1)];
    expect((await call(PATH, 'ana@ug.uchile.cl', { items })).status).toBe(404);
  });

  it('changes at once what the students get', async () => {
    const { call } = await withPieces();
    const catalog = async () =>
      (await call('/api/catalog', 'ana@ug.uchile.cl')).headers.get('ETag');
    const before = await catalog();
    const items = [move('course:fisica', null, 1), move('note:AP-F-1', null, 1)];
    expect((await call(PATH, PIECES_ADMIN, { items })).status).toBe(200);
    expect(await catalog()).not.toBe(before);
  });

  it('says why nothing was published, and of which piece', async () => {
    const { call } = await withPieces();
    const refused = async (...items: object[]) => {
      const r = await call(PATH, PIECES_ADMIN, { items });
      return { status: r.status, ...(await r.json<object>()) };
    };
    expect(await refused(move('note:AP-F-1', null, 1))).toEqual({
      status: 409,
      error: 'publication_refused',
      message:
        'No se publicó nada: note:AP-F-1 necesita que antes, o junto con ella, se publique su ramo.',
      reason: 'needs_course',
      item: 'note:AP-F-1',
    });
    expect(await refused(move('note:AP-F-1', 4, 1))).toMatchObject({ reason: 'changed_since' });
  });

  it.each([
    ['nothing', { items: [] }],
    ['the same piece twice', { items: [move('a', null, 1), move('a', 1, 2)] }],
    ['withdrawing without a reason', { items: [move('a', 1, null)] }],
    ['no JSON', undefined],
  ])('does not understand %s', async (_, body) => {
    const { app, call } = await piecesApp();
    const headers = { Authorization: `Bearer ${PIECES_ADMIN}` };
    const r = body
      ? await call(PATH, PIECES_ADMIN, body)
      : await app.request(PATH, { method: 'POST', headers, body: '{' });
    expect(r.status).toBe(400);
  });
});
