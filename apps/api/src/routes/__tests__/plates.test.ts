// The routes of «Atlas anatomía»: the books, a search and a plate, the published ones for a student and the draft's
// for an administrator in the admin mode, with their images signed and their inputs checked.
import { describe, expect, it } from 'vitest';
import { PREVIEW_HEADER } from '@qv/schema/http';
import { PlateBooks, PlateDetail, PlateSearchResponse } from '@qv/schema/plates';
import { ContentBundle } from '@qv/schema';
import { memoryRepository } from '../../adapters/memory/content';
import { createApp } from '../../app';
import { MediaSigner } from '../../services/mediaSigner';
import { ADMIN, PLATE_ID, cacheApp } from '../../test/cacheApp';
import { PLATE_IMAGE, PLATE_THUMB, testPlates } from '../../test/plates';

const PREVIEW = { [PREVIEW_HEADER]: 'draft' };

describe('the plates', () => {
  it('while a publication writes the atlas, each route says it is updating', async () => {
    const { get } = cacheApp({ plates: testPlates('publicado', true) });
    for (const path of [
      '/api/plates/books',
      '/api/plates/search?q=nervio',
      `/api/plates/${PLATE_ID}`,
    ]) {
      const r = await get(path);
      expect(r.status, path).toBe(503);
      expect(await r.json(), path).toMatchObject({ error: 'plates_updating' });
    }
    expect((await get('/api/plates/atlas:p-9')).status).toBe(503);
  });

  it('a plate that is not there, with the atlas not updating, does not exist', async () => {
    const { get } = cacheApp();
    expect((await get('/api/plates/atlas:p-9')).status).toBe(404);
  });

  it('the books', async () => {
    const { get } = cacheApp();
    const r = await get('/api/plates/books');
    expect(r.status).toBe(200);
    expect(PlateBooks.parse(await r.json()).books[0]).toMatchObject({
      id: 'atlas',
      title: 'Atlas publicado',
    });
  });

  it('a search, with its thumbnails signed', async () => {
    const { get } = cacheApp();
    const r = await get('/api/plates/search?q=r%C3%B3tulo&books=atlas&subject=anatomia');
    const found = PlateSearchResponse.parse(await r.json());
    expect(found).toMatchObject({ query: 'rótulo', total: 1 });
    expect(found.plates[0]!.thumb.src).toMatch(
      new RegExp(`^/api/media/${PLATE_THUMB}\\?e=\\d+&s=`),
    );
    const none = PlateSearchResponse.parse(await (await get('/api/plates/search')).json());
    expect(none).toMatchObject({ query: '', total: 0, plates: [] });
  });

  it('literal=1 searches what was typed, without correcting it', async () => {
    const { get } = cacheApp();
    const search = async (path: string) =>
      PlateSearchResponse.parse(await (await get(path)).json()).corrected;
    expect(await search('/api/plates/search?q=rotulo')).toBe('rótulo');
    expect(await search('/api/plates/search?q=rotulo&literal=1')).toBeNull();
    expect(await search('/api/plates/search?q=rotulo&literal=0')).toBe('rótulo');
  });

  it('a search with a filter or a cursor that is not one is refused', async () => {
    const { get } = cacheApp();
    for (const query of [
      'books=Atlas',
      'books=a,,b',
      'subject=Anato',
      'cursor=-1',
      'cursor=123456',
      'literal=yes',
      `books=${'a,'.repeat(21)}a`,
    ]) {
      const r = await get(`/api/plates/search?q=x&${query}`);
      expect(r.status, query).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid_plate_search' });
    }
  });

  it('a search of more than twelve words is refused, saying so', async () => {
    const { get } = cacheApp();
    const r = await get(`/api/plates/search?q=${'aci+'.repeat(13)}`);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({
      error: 'plate_search_too_long',
      message: 'Busca con 12 palabras o menos.',
    });
    expect((await get(`/api/plates/search?q=${'aci+'.repeat(12)}`)).status).toBe(200);
  });

  it('a plate, with its images signed; one that does not exist, or a bad id, is not found', async () => {
    const { get } = cacheApp();
    const plate = PlateDetail.parse(await (await get(`/api/plates/${PLATE_ID}`)).json());
    expect(plate.image.src).toMatch(new RegExp(`^/api/media/${PLATE_IMAGE}\\?e=\\d+&s=`));
    expect(plate.title).toBe('Lámina publicado');
    const missing = await get('/api/plates/atlas:p-9');
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ error: 'not_found' });
    const bad = await get('/api/plates/atlas:a--b');
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: 'invalid_plate' });
    expect((await get('/api/plates/ATLAS')).status).toBe(404);
  });

  it('nothing without a session', async () => {
    const { app } = cacheApp();
    for (const path of ['/api/plates/books', '/api/plates/search?q=r', `/api/plates/${PLATE_ID}`]) {
      expect((await app.request(path)).status, path).toBe(401);
    }
  });

  it("the draft's only for an administrator in the admin mode, who can still ask for the published", async () => {
    const { get } = cacheApp();
    const title = async (token: string, headers = {}, query = '') =>
      PlateDetail.parse(await (await get(`/api/plates/${PLATE_ID}${query}`, token, headers)).json())
        .title;
    expect(await title('ana', PREVIEW)).toBe('Lámina publicado');
    expect(await title(ADMIN)).toBe('Lámina publicado');
    expect(await title(ADMIN, PREVIEW)).toBe('Lámina borrador');
    expect(await title(ADMIN, PREVIEW, '?source=published')).toBe('Lámina publicado');
    const books = PlateBooks.parse(await (await get('/api/plates/books', ADMIN, PREVIEW)).json());
    expect(books.books[0]!.title).toBe('Atlas borrador');
  });

  it('a Worker without the plates has none', async () => {
    const app = createApp({
      verifier: { verify: async () => ({ id: 'a', email: 'a@ug.uchile.cl' }) },
      repository: memoryRepository(
        ContentBundle.parse({ semesters: [], courses: [], assessments: [], notes: [] }),
      ),
      media: { get: async () => null },
      signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
    });
    const get = (path: string) => app.request(path, { headers: { Authorization: 'Bearer a' } });
    expect(await (await get('/api/plates/books')).json()).toEqual({ books: [] });
    expect(await (await get('/api/plates/search?q=nervio')).json()).toEqual({
      query: 'nervio',
      corrected: null,
      total: 0,
      similar: 0,
      books: [],
      plates: [],
      next: null,
      synonyms: null,
    });
    expect((await get(`/api/plates/${PLATE_ID}`)).status).toBe(404);
  });

  it('a plate the database sends as a stream is signed the same', async () => {
    const plates = testPlates('en flujo');
    const app = createApp({
      verifier: { verify: async () => ({ id: 'a', email: 'a@ug.uchile.cl' }) },
      repository: memoryRepository(
        ContentBundle.parse({ semesters: [], courses: [], assessments: [], notes: [] }),
      ),
      media: { get: async () => null },
      signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
      plates: {
        ...plates,
        plateJson: async (id) => {
          const text = await plates.plateJson(id);
          return typeof text === 'string' ? new Response(text).body : null;
        },
      },
    });
    const r = await app.request(`/api/plates/${PLATE_ID}`, {
      headers: { Authorization: 'Bearer a' },
    });
    expect(PlateDetail.parse(await r.json()).image.src).toMatch(/^\/api\/media\/plates\//);
  });
});
