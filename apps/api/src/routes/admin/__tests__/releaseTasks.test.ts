// Tests for publishing and undoing from the panel: the start, the batches, the finish with its announcement,
// discarding, the refusals and who can.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CONTENT_SCHEMA_VERSION,
  PublishResponse,
  PublishStarted,
  ReleaseTask,
  RevertResult,
} from '@qv/schema';
import { ADMIN, FP, createDraftApp, state } from '../../../test/draftApp';

let request: Awaited<ReturnType<typeof createDraftApp>>['request'];

beforeAll(async () => {
  ({ request } = await createDraftApp());
});

describe('publishing and undoing', () => {
  const CHECKS = { blocking: 0, pending: 0, ready: true, warnings: [], marks: [] };
  const post = (path: string, email: string, body: unknown) =>
    request(
      path,
      email,
      { 'Content-Type': 'application/json' },
      { method: 'POST', body: JSON.stringify(body) },
    );

  it('publishes the draft the panel showed, with this Worker’s content version and who asks; no-store', async () => {
    state.published.length = 0;
    state.refusal = null;
    const r = await post('/api/admin/release/publish', ADMIN, {
      fingerprint: FP,
      title: '  Biología celular · Certamen 2 ',
      checks: CHECKS,
      schemaVersion: 99,
      by: 'otro@ug.uchile.cl',
      marks: ['announcement'],
    });
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(PublishStarted.parse(await r.json())).toMatchObject({
      id: 7,
      task: { stage: 'finish' },
    });
    expect(state.published).toEqual([
      {
        fingerprint: FP,
        title: 'Biología celular · Certamen 2',
        checks: CHECKS,
        schemaVersion: CONTENT_SCHEMA_VERSION,
        marks: [],
        by: ADMIN,
      },
    ]);
  });

  it('the finish brings the announcement; without the announcements configured it says it failed', async () => {
    state.tasks.length = 0;
    state.refusal = null;
    const r = await post('/api/admin/release/publish/finish', ADMIN, {
      id: 7,
      announcement: { kind: 'update', title: 'Clase 11 reescrita', body: '', items: [] },
    });
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(PublishResponse.parse(await r.json())).toMatchObject({ id: 7, announcement: 'failed' });
    const plain = await post('/api/admin/release/publish/finish', ADMIN, { id: 7 });
    expect(await plain.json()).toMatchObject({ announcement: 'none' });
    expect(state.tasks).toEqual([`finish publish 7 ${ADMIN}`, `finish publish 7 ${ADMIN}`]);
  });

  it('the batches and discarding, of publishing and of undoing, for the release asked and by who asks', async () => {
    state.tasks.length = 0;
    state.refusal = null;
    for (const path of ['publish/step', 'publish/discard', 'revert/step', 'revert/discard']) {
      const r = await post(`/api/admin/release/${path}`, ADMIN, { id: 7 });
      expect(r.status, path).toBe(200);
      expect(ReleaseTask.parse(await r.json()).releaseId).toBe(7);
    }
    const undone = await post('/api/admin/release/revert/finish', ADMIN, { id: 7 });
    expect(RevertResult.parse(await undone.json())).toMatchObject({ id: 7 });
    expect(state.tasks).toEqual([
      `step publish 7 ${ADMIN}`,
      `discard publish 7 ${ADMIN}`,
      `step revert 7 ${ADMIN}`,
      `discard revert 7 ${ADMIN}`,
      `finish revert 7 ${ADMIN}`,
    ]);
  });

  it('a task half done: what refuses, with its code', async () => {
    for (const [path, reason, code] of [
      ['publish', 'busy', 'release_busy'],
      ['revert', 'busy', 'release_busy'],
      ['publish/step', 'changed', 'release_task_changed'],
      ['revert/step', 'changed', 'release_task_changed'],
      ['publish/finish', 'pending', 'release_pending'],
      ['revert/finish', 'pending', 'release_pending'],
      ['publish/step', 'discarding', 'release_discarding'],
      ['publish/discard', 'no_task', 'release_no_task'],
      ['publish/finish', 'unique', 'release_unique'],
    ] as const) {
      state.refusal = reason;
      const body = path === 'publish' ? { fingerprint: FP, title: 't', checks: CHECKS } : { id: 7 };
      const r = await post(`/api/admin/release/${path}`, ADMIN, body);
      expect(r.status, `${path} ${reason}`).toBe(reason === 'unique' ? 422 : 409);
      expect((await r.json<{ error: string }>()).error, `${path} ${reason}`).toBe(code);
    }
    state.refusal = null;
  });

  it('a batch, a finish or a discard of something odd is 400, and the database is not asked', async () => {
    state.tasks.length = 0;
    for (const path of ['publish/step', 'publish/finish', 'publish/discard', 'revert/step']) {
      for (const body of [null, {}, { id: 'x' }, { id: 0 }]) {
        expect((await post(`/api/admin/release/${path}`, ADMIN, body)).status, path).toBe(400);
      }
    }
    const site = { kind: 'site', title: 'x', body: '', items: [] };
    const r = await post('/api/admin/release/publish/finish', ADMIN, { id: 7, announcement: site });
    expect(r.status).toBe(400);
    expect(state.tasks).toEqual([]);
  });

  it('says why the database refused: 409 if the draft changed, 422 for the rest', async () => {
    for (const [reason, status, code] of [
      ['fingerprint', 409, 'release_changed'],
      ['marks', 422, 'release_marks'],
      ['blocked', 422, 'release_blocked'],
      ['schema_version', 422, 'release_schema_version'],
      ['unpublished', 422, 'release_unpublished'],
      ['imaios', 422, 'release_imaios'],
      ['plates', 422, 'release_plates'],
      ['empty', 409, 'release_empty'],
      ['drift', 422, 'release_drift'],
      ['unique', 422, 'release_unique'],
      ['something new', 400, 'invalid_release'],
    ] as const) {
      state.refusal = reason;
      const r = await post('/api/admin/release/publish', ADMIN, {
        fingerprint: FP,
        title: 't',
        checks: CHECKS,
      });
      expect(r.status, reason).toBe(status);
      expect((await r.json<{ error: string }>()).error, reason).toBe(code);
    }
    state.refusal = null;
  });

  it('the refusals that name something say what', async () => {
    const message = async (path: string, body: unknown) =>
      (await (await post(path, ADMIN, body)).json<{ message: string }>()).message;
    const publishBody = { fingerprint: FP, title: 't', checks: CHECKS };
    state.refusalDetail = 'notes (notes_slug_key): Key (slug)=(clase-08) already exists.';
    state.refusal = 'unique';
    expect(await message('/api/admin/release/publish', publishBody)).toMatch(
      /dos pasos.*Detalle: notes \(notes_slug_key\): Key \(slug\)=\(clase-08\)/,
    );
    state.refusal = 'public_changed';
    state.refusalDetail = 'taken off after it: note AP-BC-C2-10 (2026-11-07 12:00:00+00)';
    expect(await message('/api/admin/release/revert', { id: 7 })).toMatch(
      /Detalle: taken off after it: note AP-BC-C2-10/,
    );
    state.refusal = 'fingerprint';
    state.refusalDetail = 'the draft or what is published changed since the panel showed it';
    expect(await message('/api/admin/release/publish', publishBody)).not.toMatch(/Detalle/);
    state.refusal = null;
    state.refusalDetail = null;
  });

  it('an odd body is 400, and the database is not asked', async () => {
    state.published.length = 0;
    for (const body of [
      null,
      { fingerprint: 'x', title: 't', checks: CHECKS },
      { fingerprint: FP, title: '', checks: CHECKS },
      { fingerprint: FP, title: 't' },
      { fingerprint: FP, title: 't', checks: { ...CHECKS, blocking: -1 } },
    ]) {
      expect((await post('/api/admin/release/publish', ADMIN, body)).status).toBe(400);
    }
    expect(state.published).toEqual([]);
  });

  it('undoes the last one, by who asks; says why not', async () => {
    state.reverted.length = 0;
    state.refusal = null;
    const ok = await post('/api/admin/release/revert', ADMIN, { id: 7 });
    expect(ok.status).toBe(200);
    expect(state.reverted).toEqual([{ id: 7, by: ADMIN }]);
    for (const [reason, code] of [
      ['not_last', 'release_not_last'],
      ['reverted', 'release_reverted'],
      ['migrated', 'release_migrated'],
      ['public_changed', 'release_public_changed'],
    ] as const) {
      state.refusal = reason;
      const r = await post('/api/admin/release/revert', ADMIN, { id: 7 });
      expect(r.status, reason).toBe(409);
      expect((await r.json<{ error: string }>()).error).toBe(code);
    }
    state.refusal = null;
    expect((await post('/api/admin/release/revert', ADMIN, { id: 'x' })).status).toBe(400);
    const notJson = await request(
      '/api/admin/release/revert',
      ADMIN,
      { 'Content-Type': 'application/json' },
      { method: 'POST', body: 'no es json' },
    );
    expect(notJson.status).toBe(400);
    expect(await notJson.json()).toMatchObject({ error: 'invalid_release' });
  });

  it('a student gets «no existe», and nothing is published nor undone', async () => {
    state.published.length = 0;
    state.reverted.length = 0;
    state.tasks.length = 0;
    const student = 'ana@ug.uchile.cl';
    expect(
      (
        await post('/api/admin/release/publish', student, {
          fingerprint: FP,
          title: 't',
          checks: CHECKS,
        })
      ).status,
    ).toBe(404);
    expect((await post('/api/admin/release/revert', student, { id: 7 })).status).toBe(404);
    for (const path of ['publish', 'revert'].flatMap((k) =>
      ['step', 'finish', 'discard'].map((a) => `/api/admin/release/${k}/${a}`),
    )) {
      expect((await post(path, student, { id: 7 })).status, path).toBe(404);
    }
    expect((await request('/api/admin/releases', student)).status).toBe(404);
    expect(state.published).toEqual([]);
    expect(state.reverted).toEqual([]);
    expect(state.tasks).toEqual([]);
  });
});
