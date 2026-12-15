// `GET /api/curriculum`: the published curriculum for a student, the draft's in the admin mode, 404 while there is none;
// and the catalog, which says whether the same side has one.
import { describe, expect, it, vi } from 'vitest';
import { Catalog } from '@qv/schema';
import { Curriculum } from '@qv/schema/curriculum';
import { PREVIEW_HEADER, apiPaths } from '@qv/schema/http';
import { memoryRepository } from '../../adapters/memory/content';
import { ADMIN, cacheApp, testBundle } from '../../test/cacheApp';
import { testCurriculum } from '../../test/curriculum';

describe('the curriculum', () => {
  it('a student gets the published one, checked by its schema', async () => {
    const { get } = cacheApp();
    const r = await get('/api/curriculum');
    expect(r.status).toBe(200);
    expect(Curriculum.parse(await r.json())).toMatchObject({
      source: 'publicado',
      courses: [{ id: 'anatomia-2' }, { id: 'fisica', requires: ['anatomia-2'] }],
    });
  });

  it("an administrator in the admin mode gets the draft's", async () => {
    const { get } = cacheApp();
    const r = await get('/api/curriculum', ADMIN, { [PREVIEW_HEADER]: 'draft' });
    expect(Curriculum.parse(await r.json()).source).toBe('borrador');
  });

  it('the catalog says there is one only where there is one: published for a student, the draft in the admin mode', async () => {
    const { get } = cacheApp({
      repository: memoryRepository(testBundle('publicado')),
      preview: memoryRepository(testBundle('borrador'), testCurriculum('borrador')),
    });
    const flag = async (path: string, token?: string, headers?: Record<string, string>) =>
      Catalog.parse(await (await get(path, token, headers)).json()).hasCurriculum;
    expect(await flag('/api/catalog')).toBeUndefined();
    expect(await flag('/api/catalog', ADMIN, { [PREVIEW_HEADER]: 'draft' })).toBe(true);
    expect(
      await flag(apiPaths.catalog(true), ADMIN, { [PREVIEW_HEADER]: 'draft' }),
    ).toBeUndefined();
    expect(await flag('/api/catalog', 'ana', { [PREVIEW_HEADER]: 'draft' })).toBeUndefined();
  });

  it('and with one published, a student’s catalog says so', async () => {
    const { get } = cacheApp();
    const catalog = Catalog.parse(await (await get('/api/catalog')).json());
    expect(catalog.hasCurriculum).toBe(true);
  });

  it('a curriculum that cannot be read (a database before its migration) leaves the catalog without it', async () => {
    const published = memoryRepository(testBundle('publicado'));
    const { get } = cacheApp({
      repository: { ...published, curriculum: () => Promise.reject(new Error('no existe')) },
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const r = await get('/api/catalog');
      expect(r.status).toBe(200);
      expect(Catalog.parse(await r.json()).hasCurriculum).toBeUndefined();
      expect(String(error.mock.calls[0]?.[0])).toMatch(/no existe/);
    } finally {
      error.mockRestore();
    }
  });
});
