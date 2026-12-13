// Tests for the demo's «Atlas anatomía»: the made-up plates of the e2e content searched with the real SQL in PGlite.
import { copyFile, mkdtemp, readdir, rm, stat, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { demoPlates } from '../demoPlates';

const E2E_CONTENT = resolve(import.meta.dirname, '../../../../web/e2e/content');
let folder: string;

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'qv-demo-plates-test-'));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

const text = (body: string | ReadableStream<Uint8Array> | null) => new Response(body).text();

const search = (query: string, books: string[] = []) => ({
  query,
  books,
  subject: null,
  after: 0,
  limit: 24,
  literal: false,
});

interface Found {
  total: number;
  plates: { id: string; bookId: string }[];
}

describe('demoPlates', () => {
  it('without plates.json the demo has no atlas', async () => {
    expect(await demoPlates(folder, {})).toBeNull();
  });

  it('QV_DEMO_PLATES=private without the private repository says why', async () => {
    await expect(
      demoPlates(folder, { QV_DEMO_PLATES: 'private', QV_PRIVATE_DIR: join(folder, 'nada') }),
    ).rejects.toThrow(/QV_DEMO_PLATES=private/);
  });

  it('searches the plates of a dry run: the database is made once, kept for the next start and made again if the kept one is cut', async () => {
    // (the kept database goes to this test's folder, so the first round always makes it)
    vi.stubEnv('TMPDIR', folder);
    await copyFile(join(E2E_CONTENT, 'plates.json'), join(folder, 'plates.json'));
    for (let round = 0; round < 2; round++) {
      const plates = await demoPlates(folder, {});
      expect(plates?.media).toBeNull();
      const repository = plates!.repository;
      expect((await repository.books()).map((b) => b.id)).toEqual(['atlas', 'esquemas']);
      const found = JSON.parse(
        await text(await repository.searchJson(search('nervio frenico'))),
      ) as Found;
      expect(found.plates.map((p) => p.id)).toContain('atlas:p-1');
      expect(found.total).toBeGreaterThan(0);
      const inOneBook = JSON.parse(
        await text(await repository.searchJson(search('nervio frenico', ['esquemas']))),
      ) as Found;
      expect(new Set(inOneBook.plates.map((p) => p.bookId))).toEqual(new Set(['esquemas']));
      expect(JSON.parse(await text(await repository.plateJson('atlas:p-2')))).toMatchObject({
        id: 'atlas:p-2',
      });
      expect(await repository.plateJson('atlas:p-999')).toBeNull();
      expect(await repository.updating()).toBe(false);
    }
    const kept = join(folder, 'qv-demo-plates');
    const [tar] = await readdir(kept);
    const whole = (await stat(join(kept, tar!))).size;
    await truncate(join(kept, tar!), 1000);
    const again = await demoPlates(folder, {});
    expect((await again!.repository.books()).map((b) => b.id)).toEqual(['atlas', 'esquemas']);
    expect(await readdir(kept)).toEqual([tar]);
    expect((await stat(join(kept, tar!))).size).toBe(whole);
  }, 180_000);

  it('a database that cannot be kept is logged, and the atlas answers with that error', async () => {
    const notAFolder = join(folder, 'archivo');
    await writeFile(notAFolder, '');
    vi.stubEnv('TMPDIR', notAFolder);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await copyFile(join(E2E_CONTENT, 'plates.json'), join(folder, 'plates.json'));
    const plates = await demoPlates(folder, {});
    await expect(plates!.repository.books()).rejects.toThrow(/ENOTDIR/);
    expect(logged).toHaveBeenCalledWith('Atlas anatomía (demo):', expect.any(Error));
  }, 120_000);
});
