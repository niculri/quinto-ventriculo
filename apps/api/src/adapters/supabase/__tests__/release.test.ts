// Tests for the release repository against a fake PostgREST: publishing and undoing, and what a refusal looks like.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { failed, fakeContentClient, ok } from '../../../test/contentClient';
import { KEY, startFakePostgrest } from '../../../test/postgrest';
import { supabaseReleaseRepository } from '../release';

let fake: Awaited<ReturnType<typeof startFakePostgrest>>;

beforeAll(async () => {
  fake = await startFakePostgrest();
});

afterAll(() => fake.close());

describe('publishing and undoing through PostgREST', () => {
  const input = {
    fingerprint: 'f'.repeat(32),
    title: 'Biología celular · Certamen 2',
    schemaVersion: 1,
    checks: { blocking: 0, pending: 0, ready: true, warnings: [], marks: [] },
    marks: [],
    by: 'dueno@ug.uchile.cl',
  };

  it('sends what publishing needs as its argument p, and reads what it did', async () => {
    fake.seen.length = 0;
    const r = await supabaseReleaseRepository(fake.base, KEY).publish(input);
    expect(r).toMatchObject({
      ok: true,
      result: { id: 3, title: input.title, task: { total: 0 } },
    });
    expect(JSON.parse(fake.seen.at(-1)!.body)).toEqual({ p: input });
  });

  it('a refusal is its reason and detail; any other error, an error', async () => {
    const repo = supabaseReleaseRepository(fake.base, KEY);
    expect(await repo.publish({ ...input, title: 'cambió' })).toEqual({
      ok: false,
      reason: 'fingerprint',
      detail: 'x',
    });
    expect(await repo.revert(2, 'x')).toEqual({
      ok: false,
      reason: 'public_changed',
      detail: 'note X',
    });
    await expect(repo.publish({ ...input, title: 'roto' })).rejects.toThrow(/publish_release/);
    await expect(repo.revert(99, 'x')).rejects.toThrow(/revert_release/);
    expect(await repo.revert(1, 'x')).toMatchObject({ ok: true, result: { id: 1 } });
  });
});

describe('the task of a release, with a client that answers what the test says', () => {
  const TASK = {
    releaseId: 4,
    kind: 'publish',
    title: 'Atlas',
    undoing: false,
    startedAt: '2026-12-06T12:00:00+00:00',
    startedBy: 'dueno@ug.uchile.cl',
    total: 9000,
    done: 4000,
    tables: [{ table: 'plate_terms', total: 9000, done: 4000 }],
    stage: 'batches',
  };
  const RESULT = { id: 4, publishedAt: '2026-12-06T12:01:00+00:00', changes: {} };

  it('each batch, finish and discard calls its function with p, and reads its answer', async () => {
    const { client, calls } = fakeContentClient({
      'rpc:release_task': ok(TASK),
      'rpc:publish_release_step': ok(TASK),
      'rpc:publish_release_discard': ok({ ...TASK, stage: 'discarding', undoing: true }),
      'rpc:revert_release_step': ok({ ...TASK, kind: 'revert' }),
      'rpc:revert_release_discard': ok({ ...TASK, kind: 'revert', stage: 'discarded' }),
      'rpc:publish_release_finish': ok({ ...RESULT, title: 'Atlas' }),
      'rpc:revert_release_finish': ok({ ...RESULT, revertedAt: RESULT.publishedAt }),
      'rpc:revert_release': ok({ id: 4, task: { ...TASK, kind: 'revert' } }),
    });
    const repo = supabaseReleaseRepository('https://c.example.co', 'k', client);
    const by = 'dueno@ug.uchile.cl';
    expect(await repo.step('publish', 4, by)).toEqual({ ok: true, result: TASK });
    expect(await repo.discard('publish', 4, by)).toMatchObject({ result: { stage: 'discarding' } });
    expect(await repo.step('revert', 4, by)).toMatchObject({ result: { kind: 'revert' } });
    expect(await repo.discard('revert', 4, by)).toMatchObject({ result: { stage: 'discarded' } });
    expect(await repo.publishFinish(4, by)).toMatchObject({ ok: true, result: { id: 4 } });
    expect(await repo.revertFinish(4, by)).toMatchObject({ ok: true, result: { id: 4 } });
    expect(await repo.revert(4, by)).toMatchObject({ ok: true, result: { task: { total: 9000 } } });
    expect(calls.map((c) => [c.key, c.args])).toEqual(
      [
        'publish_release_step',
        'publish_release_discard',
        'revert_release_step',
        'revert_release_discard',
        'publish_release_finish',
        'revert_release_finish',
        'revert_release',
      ].map((fn) => [`rpc:${fn}`, { p: { id: 4, by } }]),
    );
  });

  it('a batch that finds the rows moved is the refusal «changed»; a busy one, «busy»', async () => {
    const { client } = fakeContentClient({
      'rpc:publish_release_step': failed('release_batch: changed', 'P0422', 'plate_terms: 2 rows'),
      'rpc:revert_release': failed('revert_release: busy', 'P0422'),
      'rpc:publish_release_finish': failed('something else: changed', 'P0422'),
      'rpc:publish_release_discard': failed('publish_release_discard: no_task', 'P0422'),
      'rpc:revert_release_finish': failed('revert_release_finish: pending', 'P0422'),
    });
    const repo = supabaseReleaseRepository('https://c.example.co', 'k', client);
    expect(await repo.step('publish', 4, 'x')).toEqual({
      ok: false,
      reason: 'changed',
      detail: 'plate_terms: 2 rows',
    });
    expect(await repo.revert(4, 'x')).toMatchObject({ ok: false, reason: 'busy' });
    await expect(repo.publishFinish(4, 'x')).rejects.toThrow(/publish_release_finish/);
    expect(await repo.discard('publish', 4, 'x')).toMatchObject({ ok: false, reason: 'no_task' });
    expect(await repo.revertFinish(4, 'x')).toMatchObject({ ok: false, reason: 'pending' });
  });
});

describe('the other calls of the release, with a client that answers what the test says', () => {
  const repo = (answers: Parameters<typeof fakeContentClient>[0]) => {
    const { client, calls } = fakeContentClient(answers);
    return { repo: supabaseReleaseRepository('https://c.example.co', 'k', client), calls };
  };

  const text = (key: string) => ({
    kind: 'article',
    key,
    assessmentId: null,
    label: key,
    text: 't',
  });

  it('the checks read the new texts and images in one call', async () => {
    const { repo: r, calls } = repo({
      'rpc:release_check_inputs': ok({ texts: [text('a:1#')], media: ['cards/a.webp'] }),
    });
    expect(await r.checkInputs()).toEqual({ texts: [text('a:1#')], media: ['cards/a.webp'] });
    expect(calls.map((c) => c.key)).toEqual(['rpc:release_check_inputs']);
  });

  it('a database without that function yet gives every page of the old ones, the biggest they give', async () => {
    const page = <T>(items: T[], next: string | null) => ({ items, next });
    const { repo: r, calls } = repo({
      'rpc:release_check_inputs': failed('Could not find the function', 'PGRST202'),
      'rpc:release_texts': ({ args }) =>
        ok(
          (args as { after_key: string | null }).after_key
            ? page([text('k2')], null)
            : page([text('k1')], 'k1'),
        ),
      'rpc:release_media': ({ args }) =>
        ok(
          (args as { after_key: string | null }).after_key
            ? { keys: ['b.png'], next: null }
            : { keys: ['a.png'], next: 'a.png' },
        ),
    });
    expect(await r.checkInputs()).toEqual({
      texts: [text('k1'), text('k2')],
      media: ['a.png', 'b.png'],
    });
    expect(calls.slice(1).map((c) => [c.key, c.args])).toEqual([
      ['rpc:release_texts', { after_key: null, max_rows: 1000 }],
      ['rpc:release_texts', { after_key: 'k1', max_rows: 1000 }],
      ['rpc:release_media', { after_key: null, max_rows: 1000 }],
      ['rpc:release_media', { after_key: 'a.png', max_rows: 1000 }],
    ]);
  });

  it('any other failure of the checks says which function', async () => {
    const { repo: r } = repo({ 'rpc:release_check_inputs': failed('caído', 'P0001') });
    await expect(r.checkInputs()).rejects.toThrow('Content database (release_check_inputs): caído');
    const old = repo({
      'rpc:release_check_inputs': failed('x', 'PGRST202'),
      'rpc:release_texts': ok({ items: [], next: null }),
      'rpc:release_media': failed('caído'),
    });
    await expect(old.repo.checkInputs()).rejects.toThrow('Content database (release_media): caído');
    const noTexts = repo({
      'rpc:release_check_inputs': failed('x', 'PGRST202'),
      'rpc:release_texts': failed('caído'),
    });
    await expect(noTexts.repo.checkInputs()).rejects.toThrow(
      'Content database (release_texts): caído',
    );
  });

  it('the suggested announcement as text; a database without it yet has none; any other failure says so', async () => {
    const saved = { title: 'Clases nuevas', body: 'Tres clases.' };
    expect(
      JSON.parse(await repo({ 'rpc:release_announcement': ok(saved) }).repo.announcementJson()),
    ).toEqual(saved);
    expect(await repo({ 'rpc:release_announcement': ok(null) }).repo.announcementJson()).toBe(
      'null',
    );
    expect(
      await repo({
        'rpc:release_announcement': failed('Could not find the function', 'PGRST202'),
      }).repo.announcementJson(),
    ).toBe('null');
    await expect(
      repo({ 'rpc:release_announcement': failed('caído', 'P0001') }).repo.announcementJson(),
    ).rejects.toThrow('Content database (release_announcement): caído');
  });

  it('a mark on an old fingerprint (P0409) is stale; any other error is an error', async () => {
    const mark = ['f'.repeat(32), 'phone', true, 'ana'] as const;
    const stale = repo({ 'rpc:set_release_mark': failed('set_release_mark: stale', 'P0409') });
    expect(await stale.repo.setMark(...mark)).toBe('stale');
    const other = repo({ 'rpc:set_release_mark': failed('caído', 'P0001') });
    await expect(other.repo.setMark(...mark)).rejects.toThrow(
      'Content database (set_release_mark): caído',
    );
    const noCode = repo({ 'rpc:set_release_mark': failed('caído') });
    await expect(noCode.repo.setMark(...mark)).rejects.toThrow('set_release_mark');
  });

  it('the marks that come back are read one by one', async () => {
    const { repo: r, calls } = repo({
      'rpc:set_release_mark': ok([{ mark: 'phone', checkedBy: 'ana', checkedAt: '2026-11-01' }]),
    });
    expect(await r.setMark('f'.repeat(32), 'phone', false, 'ana')).toEqual([
      { mark: 'phone', checkedBy: 'ana', checkedAt: '2026-11-01' },
    ]);
    expect(calls[0]!.args).toEqual({
      fingerprint: 'f'.repeat(32),
      mark: 'phone',
      checked: false,
      checked_by: 'ana',
    });
  });

  it('the log asks for 50 and a failure says which function', async () => {
    const good = repo({ 'rpc:release_log': ok({ releases: [] }) });
    expect(await good.repo.log()).toEqual({ releases: [] });
    expect(good.calls[0]!.args).toEqual({ max_rows: 50 });
    await expect(repo({ 'rpc:release_log': failed('caído') }).repo.log()).rejects.toThrow(
      'Content database (release_log): caído',
    );
  });

  it('a refusal needs both its SQLSTATE and its reason: a reason alone, or a code alone, is an error', async () => {
    const wrongCode = repo({ 'rpc:revert_release': failed('revert_release: not_last', 'P0001') });
    await expect(wrongCode.repo.revert(1, 'x')).rejects.toThrow('revert_release');
    const noReason = repo({ 'rpc:revert_release': failed('algo raro', 'P0409') });
    await expect(noReason.repo.revert(1, 'x')).rejects.toThrow('algo raro');
    const refused = repo({
      'rpc:revert_release': failed('revert_release: not_last', 'P0422', 'detalle'),
    });
    expect(await refused.repo.revert(1, 'x')).toEqual({
      ok: false,
      reason: 'not_last',
      detail: 'detalle',
    });
  });
});
