// Tests for the release panel's endpoints: the summary and the suggested announcement, the items, the marks, the log.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  CONTENT_SCHEMA_VERSION,
  PREVIEW_HEADER,
  ReleaseCheckResult,
  ReleaseLog,
  ReleaseOverview,
} from '@qv/schema';
import { memoryRepository } from '../../../adapters/memory/content';
import { createApp } from '../../../app';
import { MediaSigner } from '../../../services/mediaSigner';
import { ADMIN, FP, bundle, createDraftApp, releases, state } from '../../../test/draftApp';
import { titleOf } from '../../../test/draftApp';

let request: Awaited<ReturnType<typeof createDraftApp>>['request'];

beforeAll(async () => {
  ({ request } = await createDraftApp());
});
beforeEach(() => {
  state.marks.length = 0;
});

describe('the release panel', () => {
  it('the summary, with the content version this Worker understands; no-store', async () => {
    const r = await request('/api/admin/release', ADMIN);
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const o = ReleaseOverview.parse(await r.json());
    expect(o.supportedSchemaVersion).toBe(CONTENT_SCHEMA_VERSION);
    expect(o.summary.fingerprint).toBe(FP);
    expect(o.browseIndexes).toEqual([{ assessmentId: 'a/b', op: 'added' }]);
    expect(o.suggestedAnnouncement).toEqual({ title: 'Clases nuevas', body: 'Tres clases.' });
  });

  it('a student gets «no existe» in every endpoint', async () => {
    for (const path of [
      '/api/admin/release',
      '/api/admin/release/items?assessment=biologia-celular/certamen-2&kind=card',
      '/api/admin/release/checks',
    ]) {
      expect((await request(path, 'ana@ug.uchile.cl')).status, path).toBe(404);
    }
    const put = await request(
      '/api/admin/release/marks',
      'ana@ug.uchile.cl',
      { 'Content-Type': 'application/json' },
      { method: 'PUT', body: JSON.stringify({ fingerprint: FP, mark: 'phone', checked: true }) },
    );
    expect(put.status).toBe(404);
    expect(state.marks).toEqual([]);
  });

  it('the items of a kind, and odd parameters: 400', async () => {
    const r = await request(
      '/api/admin/release/items?assessment=biologia-celular/certamen-2&kind=card&after=g',
      ADMIN,
    );
    expect(await r.json()).toEqual({
      items: [{ assessment: 'biologia-celular/certamen-2', kind: 'card', after: 'g' }],
      next: null,
    });
    expect((await request('/api/admin/release/items?assessment=x&kind=card', ADMIN)).status).toBe(
      400,
    );
    expect(
      (
        await request(
          '/api/admin/release/items?assessment=biologia-celular/certamen-2&kind=deck',
          ADMIN,
        )
      ).status,
    ).toBe(400);
  });

  it('the checks of the new texts and images, in one answer', async () => {
    const r = await request('/api/admin/release/checks', ADMIN);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    const checks = ReleaseCheckResult.parse(await r.json());
    expect(checks.missingImages).toEqual(['cards/falta.webp']);
    expect(checks.phrases.map(({ snippet: _s, ...hit }) => hit)).toEqual([
      {
        key: 'a:AP-BC-C2-11#',
        assessmentId: 'biologia-celular/certamen-2',
        label: 'Traducción',
        rule: 'this-term',
      },
    ]);
    expect(checks.phrases[0]!.snippet).toContain('este semestre');
  });

  it('a store that fails fails the checks: an image is never taken as there without an answer', async () => {
    const a = createApp({
      verifier: { verify: async () => ({ id: 'u', email: ADMIN }) },
      repository: memoryRepository(bundle('Traducción')),
      releases,
      media: {
        get: async () => null,
        has: async () => {
          throw new Error('R2 caído');
        },
      },
      signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
      admins: { isAdmin: async () => true },
    });
    const r = await a.request('/api/admin/release/checks', {
      headers: { Authorization: 'Bearer t' },
    });
    expect(r.status).toBe(500);
  });

  it('a mark, by who checks it; 409 if the draft changed; 400 for an odd one', async () => {
    const put = (body: unknown) =>
      request(
        '/api/admin/release/marks',
        ADMIN,
        { 'Content-Type': 'application/json' },
        { method: 'PUT', body: JSON.stringify(body) },
      );
    const ok = await put({ fingerprint: FP, mark: 'phone', checked: true });
    expect(ok.status).toBe(200);
    expect((await ok.json<{ marks: unknown[] }>()).marks).toEqual([
      expect.objectContaining({ mark: 'phone', checkedBy: ADMIN }),
    ]);
    expect(state.marks.at(-1)).toEqual({ mark: 'phone', checked: true, by: ADMIN });
    const stale = await put({ fingerprint: 'e'.repeat(32), mark: 'phone', checked: true });
    expect(stale.status).toBe(409);
    expect((await stale.json<{ error: string }>()).error).toBe('release_changed');
    expect((await put({ fingerprint: FP, mark: 'otra', checked: true })).status).toBe(400);
    expect((await put({ fingerprint: 'x', mark: 'phone', checked: true })).status).toBe(400);
  });

  it('without the users’ public key nobody is an administrator: no preview, no panel', async () => {
    const a = createApp({
      verifier: { verify: async () => ({ id: 'u', email: ADMIN }) },
      repository: memoryRepository(bundle('Traducción')),
      preview: memoryRepository(bundle('Traducción (borrador)')),
      releases,
      media: { get: async () => null },
      signer: new MediaSigner('secreto-de-prueba-0123456789-0123456789'),
    });
    const headers = { Authorization: 'Bearer t', [PREVIEW_HEADER]: 'draft' };
    expect(await titleOf(await a.request('/api/catalog', { headers }))).toBe('Traducción');
    expect((await a.request('/api/admin/release', { headers })).status).toBe(404);
  });
});

describe('the log', () => {
  it('the log, no-store', async () => {
    const r = await request('/api/admin/releases', ADMIN);
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(ReleaseLog.parse(await r.json()).releases.map((x) => x.id)).toEqual([7]);
  });
});
