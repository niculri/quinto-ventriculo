// Tests for the API of local development: its fake session, the admin mode on a draft, the folder's images and health.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PREVIEW_HEADER } from '@qv/schema/http';
import { bundle } from '../../test/draftApp';
import { testCurriculum } from '../../test/curriculum';
import { MediaSigner } from '../../services/mediaSigner';
import { DEMO_MEDIA_SECRET, DEMO_TOKEN, createDemoApp, folderMedia } from '../demo';

const KEY = `tests/${'0123456789abcdef'.repeat(2)}.webp`;
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'qv-demo-'));
  await mkdir(join(folder, 'media', 'tests'), { recursive: true });
  await writeFile(join(folder, 'media', KEY), new Uint8Array([1, 2, 3]));
  await writeFile(join(folder, 'content.json'), JSON.stringify(bundle('Publicado')));
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(folder, { recursive: true, force: true });
});

const as = (token: string, headers: Record<string, string> = {}) => ({
  headers: { Authorization: `Bearer ${token}`, ...headers },
});

describe('createDemoApp', () => {
  it('the announcements of the folder are out; without the file there are none', async () => {
    const news = async () =>
      (
        await (
          await (await createDemoApp(folder)).request('/api/news', as(DEMO_TOKEN))
        ).json<{
          announcements: { id: number }[];
        }>()
      ).announcements.map((a) => a.id);
    expect(await news()).toEqual([]);
    const row = {
      id: 4,
      releaseId: null,
      releaseTitle: null,
      releaseStatus: null,
      kind: 'site',
      title: 'Sitio',
      body: '',
      items: [],
      createdAt: '2026-11-10T14:00:00.000Z',
      createdBy: 'demo@ug.uchile.cl',
      publishAt: '2026-11-10T14:30:00.000Z',
      withdrawnAt: null,
      withdrawnBy: null,
    };
    await writeFile(join(folder, 'announcements.json'), JSON.stringify([row]));
    expect(await news()).toEqual([4]);
    // The state of a release comes from the demo's record: one that does not exist is refused.
    const app = await createDemoApp(folder);
    const saved = await app.request('/api/admin/announcements', {
      method: 'POST',
      body: JSON.stringify({ kind: 'new', title: 'T', body: '', items: [], releaseId: 1 }),
      headers: { Authorization: `Bearer ${DEMO_TOKEN}`, 'Content-Type': 'application/json' },
    });
    expect(saved.status).toBe(409);
  });

  it('publishing in the demo saves its announcement, tied to the release of its record', async () => {
    await mkdir(join(folder, 'release'));
    const fingerprint = '0'.repeat(32);
    await writeFile(
      join(folder, 'release', 'summary.json'),
      JSON.stringify({ fingerprint, schemaVersion: 1, marks: [] }),
    );
    const app = await createDemoApp(folder);
    const send = (path: string, method: string, body: unknown) =>
      app.request(path, {
        method,
        body: JSON.stringify(body),
        headers: { Authorization: `Bearer ${DEMO_TOKEN}`, 'Content-Type': 'application/json' },
      });
    for (const mark of ['phone', 'answers']) {
      await send('/api/admin/release/marks', 'PUT', { fingerprint, mark, checked: true });
    }
    const published = await send('/api/admin/release/publish', 'POST', {
      fingerprint,
      title: 'Publicación de prueba',
      checks: { blocking: 0, pending: 0, ready: true, warnings: [], marks: [] },
    });
    expect(await published.json()).toMatchObject({ id: 1, task: { stage: 'finish' } });
    const finished = await send('/api/admin/release/publish/finish', 'POST', {
      id: 1,
      announcement: { kind: 'new', title: 'Material nuevo', body: '', items: [] },
    });
    expect(await finished.json()).toMatchObject({ id: 1, announcement: 'saved' });
  });

  it('the made-up activity visits the courses of the folder’s decks, and not a deck without one', async () => {
    const deck = (id: string, courseId: string | null) => ({
      id,
      name: `Mazo ${id}`,
      description: '',
      parentId: null,
      semester: 2,
      courseId,
      assessmentId: null,
      preset: null,
      position: Number(id),
    });
    await writeFile(
      join(folder, 'content.json'),
      JSON.stringify({
        ...bundle('Publicado'),
        ankiDecks: [deck('1', 'biologia-celular'), deck('2', null)],
      }),
    );
    const app = await createDemoApp(folder);
    const report = await (await app.request('/api/admin/usage', as(DEMO_TOKEN))).json<{
      activity: { courses: { courseSlug: string }[] };
    }>();
    expect(report.activity.courses.map((c) => c.courseSlug)).toEqual(['biologia-celular']);
  });

  it('only the demo token is a session', async () => {
    const app = await createDemoApp(folder);
    expect((await app.request('/api/catalog', as(DEMO_TOKEN))).status).toBe(200);
    expect((await app.request('/api/catalog', as('otro'))).status).toBe(401);
    expect((await app.request('/api/catalog')).status).toBe(401);
  });

  it('the demo user is an administrator: the admin mode reads the draft, and the others the published', async () => {
    await mkdir(join(folder, 'draft'));
    await writeFile(join(folder, 'draft', 'content.json'), JSON.stringify(bundle('Borrador')));
    const app = await createDemoApp(folder);
    const titleOf = async (headers: Record<string, string>) =>
      (
        await (
          await app.request('/api/notes/11-traduccion', as(DEMO_TOKEN, headers))
        ).json<{
          title: string;
        }>()
      ).title;
    expect(await titleOf({})).toBe('Publicado');
    expect(await titleOf({ [PREVIEW_HEADER]: 'draft' })).toBe('Borrador');
  });

  it('the curriculum of the folder, and the draft folder’s in the admin mode; without either file there is none', async () => {
    const sourceOf = async (headers: Record<string, string> = {}) => {
      const r = await (await createDemoApp(folder)).request(
        '/api/curriculum',
        as(DEMO_TOKEN, headers),
      );
      return r.status === 200 ? (await r.json<{ source: string }>()).source : r.status;
    };
    expect(await sourceOf()).toBe(404);
    await writeFile(join(folder, 'curriculum.json'), JSON.stringify(testCurriculum('Publicada')));
    expect(await sourceOf({ [PREVIEW_HEADER]: 'draft' })).toBe('Publicada');
    await mkdir(join(folder, 'draft'));
    await writeFile(
      join(folder, 'draft', 'curriculum.json'),
      JSON.stringify(testCurriculum('Borrador')),
    );
    expect(await sourceOf()).toBe('Publicada');
    expect(await sourceOf({ [PREVIEW_HEADER]: 'draft' })).toBe('Borrador');
  });

  it('without a draft folder the admin mode shows the published content', async () => {
    const app = await createDemoApp(folder);
    const r = await app.request(
      '/api/notes/11-traduccion',
      as(DEMO_TOKEN, { [PREVIEW_HEADER]: 'draft' }),
    );
    expect((await r.json<{ title: string }>()).title).toBe('Publicado');
  });

  it('a content.json that is not a bundle stops the start', async () => {
    await writeFile(join(folder, 'content.json'), '{"notes": 3}');
    await expect(createDemoApp(folder)).rejects.toThrow();
  });

  it('the deep health follows the folder of images: there, ok; gone, 503', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await (await createDemoApp(folder)).request('/api/health/deep')).status).toBe(200);
    await rm(join(folder, 'media'), { recursive: true });
    const gone = await (await createDemoApp(folder)).request('/api/health/deep');
    expect(gone.status).toBe(503);
    expect(await gone.json()).toMatchObject({
      ok: false,
      checks: { media: 'fail', content: 'ok' },
    });
  });

  it('with a real Supabase session nobody is an administrator, not even a valid token', async () => {
    const pair = await generateKeyPair('ES256');
    const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256' };
    vi.stubGlobal('fetch', async () => Response.json({ keys: [jwk] }));
    const url = 'https://users.example.supabase.co';
    const token = await new SignJWT({ email: 'ana@ug.uchile.cl', role: 'authenticated' })
      .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
      .setSubject('00000000-0000-4000-8000-00000000000a')
      .setIssuer(`${url}/auth/v1`)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(pair.privateKey);
    const app = await createDemoApp(folder, { supabase: { url, publishableKey: 'k' } });
    expect((await app.request('/api/catalog', as(token))).status).toBe(200);
    expect((await app.request('/api/admin/site-settings', as(token))).status).toBe(404);
    expect((await app.request('/api/catalog', as(DEMO_TOKEN))).status).toBe(401);
  });
});

/** A made-up private export of «Atlas anatomía» in `root`: one book with one plate and its two images. */
async function privateExport(root: string) {
  await mkdir(join(root, 'content', 'plates'), { recursive: true });
  await writeFile(join(root, 'content', 'catalog.json'), '{}');
  const manifest = {
    id: 'atlas-anatomia',
    title: 'Atlas',
    exportDir: 'exportado',
    books: ['atlas'],
    synonyms: 'synonyms.json',
  };
  await writeFile(join(root, 'content', 'plates', 'atlas-anatomia.json'), JSON.stringify(manifest));
  const vocabulary = {
    abbreviations: {},
    synonyms: [],
    optional: [],
    exclusive: [],
    dropQualifiers: [],
  };
  await writeFile(join(root, 'content', 'plates', 'synonyms.json'), JSON.stringify(vocabulary));
  const plate = {
    id: 'atlas:p-1',
    slug: 'p-1',
    book: 'atlas',
    pdfPage: 11,
    printedPage: 1,
    plateCode: null,
    title: 'Cuello',
    section: null,
    image: { full: 'atlas/p-1.webp', thumb: 'atlas/p-1.thumb.webp', width: 100, height: 140 },
    marks: [{ id: 0, kind: 'label', text: 'Nervio frénico', box: [0.1, 0.1, 0.2, 0.05] }],
    terms: [{ text: 'Nervio frénico', marks: [0], where: 'label' }],
  };
  const book = {
    id: 'atlas',
    title: 'Atlas de prueba',
    short: 'Atlas',
    edition: null,
    language: 'es',
    subject: 'anatomia',
  };
  await mkdir(join(root, 'exportado', 'atlas'), { recursive: true });
  await writeFile(join(root, 'exportado', 'atlas.json'), JSON.stringify({ book, plates: [plate] }));
  await writeFile(join(root, 'exportado', 'atlas', 'p-1.webp'), 'lámina');
  await writeFile(join(root, 'exportado', 'atlas', 'p-1.thumb.webp'), 'miniatura');
}

describe('createDemoApp with the private export of «Atlas anatomía»', () => {
  it('searches it and serves its images, and still those of the folder', async () => {
    const root = join(folder, 'privado');
    await privateExport(root);
    vi.stubEnv('QV_DEMO_PLATES', 'private');
    vi.stubEnv('QV_PRIVATE_DIR', root);
    vi.stubEnv('QV_MATERIAL_DIR', root);
    // (the made-up folder has no real-material tests, so the pre-push hook's demand does not apply)
    vi.stubEnv('QV_REQUIRE_PRIVATE', '');
    // (the kept database goes to this test's folder)
    vi.stubEnv('TMPDIR', folder);
    const app = await createDemoApp(folder);
    const found = await (await app.request('/api/plates/search?q=frenico', as(DEMO_TOKEN))).json<{
      plates: { id: string; thumb: { src: string } }[];
    }>();
    expect(found.plates.map((p) => p.id)).toEqual(['atlas:p-1']);
    const plate = await (await app.request('/api/plates/atlas:p-1', as(DEMO_TOKEN))).json<{
      image: { src: string };
    }>();
    expect(await (await app.request(plate.image.src)).text()).toBe('lámina');
    expect(await (await app.request(found.plates[0]!.thumb.src)).text()).toBe('miniatura');
    const signer = new MediaSigner(DEMO_MEDIA_SECRET);
    const ofTheFolder = await app.request(await signer.url(KEY, Math.floor(Date.now() / 1000)));
    expect([...new Uint8Array(await ofTheFolder.arrayBuffer())]).toEqual([1, 2, 3]);
  }, 120_000);
});

describe('folderMedia', () => {
  it('serves an image of the folder as webp, and says whether it is there', async () => {
    const media = folderMedia(folder);
    const object = await media.get(KEY);
    expect(object?.contentType).toBe('image/webp');
    expect([...(object!.body as Uint8Array)]).toEqual([1, 2, 3]);
    expect(await media.has?.(KEY)).toBe(true);
  });

  it('a key that is not in the folder is not there', async () => {
    const missing = `tests/${'f'.repeat(32)}.webp`;
    expect(await folderMedia(folder).get(missing)).toBeNull();
    expect(await folderMedia(folder).has?.(missing)).toBe(false);
  });

  it('a key that tries to leave the folder is not even looked for', async () => {
    await writeFile(join(folder, 'secreto.txt'), 'no');
    const media = folderMedia(folder);
    expect(await media.get('../secreto.txt')).toBeNull();
    expect(await media.has?.('../secreto.txt')).toBe(false);
  });
});
