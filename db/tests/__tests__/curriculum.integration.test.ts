// The curriculum in the content database: the importer writes it in the draft, publishing takes it to public, undoing
// takes it back, the review of a publication says what changed, and only service_role reads it, through curriculum().
import type { PGlite } from '@electric-sql/pglite';
import { CloudTarget, saveCurriculumToDatabase } from '@qv/importer';
import type { BuiltCurriculum } from '@qv/importer';
import { beforeEach, describe, expect, it } from 'vitest';
import { bundleOf, everything, serviceRpc } from '../helpers/importFixtures';
import { memoryStore } from '../helpers/plates';
import { queriesOn } from '../helpers/queries';
import { publishToTheEnd, revertToTheEnd } from '../helpers/releases';
import { closeAfterEachTest, createDatabase } from '../pglite';

closeAfterEachTest();

let db: PGlite;
const { q, service } = queriesOn(() => db);

const curriculum = (credits: number): BuiltCurriculum => ({
  curriculum: {
    source: 'Una malla inventada',
    reviewedOn: '2026-01-02',
    internshipNote: null,
    cycles: [],
    courses: [
      {
        id: 'anatomia-1',
        name: 'Anatomía I',
        code: 'X101',
        credits,
        semester: 1,
        position: 1,
        area: 'basic-sciences',
        requires: [],
      },
    ],
  },
  hash: `h${String(credits)}`,
});

const read = async (schema: 'public' | 'draft') =>
  (
    await service<{ r: { courses: { credits: number }[] } | null }>(
      `select ${schema}.curriculum() as r`,
    )
  )[0]!.r;
const change = async () =>
  (
    await service<{ r: { change: string | null } }>(
      'select public.release_curriculum_changes() as r',
    )
  )[0]!.r.change;
const toDraft = (b: BuiltCurriculum) =>
  saveCurriculumToDatabase(
    serviceRpc(() => db, [], 'draft'),
    b,
  );

const publishDraft = async () => {
  const fp = (await service<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
  for (const mark of ['phone', 'answers']) {
    await service('select public.set_release_mark($1, $2, true, $3)', [fp, mark, 'dueño']);
  }
  return (await publishToTheEnd(service, {
    fingerprint: fp,
    title: 'Cambios del sitio',
    schemaVersion: 1,
    checks: { blocking: 0, ready: true, warnings: [] },
    by: 'dueno@ug.uchile.cl',
  })) as { id: number };
};

beforeEach(async () => {
  db = await createDatabase('content');
  const { store } = memoryStore();
  const { bundle, media } = bundleOf(everything());
  await new CloudTarget({ db: serviceRpc(() => db, []), store }).save(bundle, media);
  await service('select public.reset_draft()');
});

describe('the curriculum', () => {
  it('none until it is imported and published', async () => {
    expect(await read('public')).toBeNull();
    expect(await change()).toBeNull();
  });

  it('the draft first; publishing shows it, a second import of the same one writes nothing, undoing takes the change back', async () => {
    expect(await toDraft(curriculum(6))).toBe(true);
    expect(await toDraft(curriculum(6))).toBe(false);
    expect(await read('public')).toBeNull();
    expect((await read('draft'))?.courses[0]?.credits).toBe(6);
    expect(await change()).toBe('added');
    await publishDraft();
    expect((await read('public'))?.courses[0]?.credits).toBe(6);
    expect(await change()).toBeNull();

    await toDraft(curriculum(8));
    expect(await change()).toBe('changed');
    const second = await publishDraft();
    expect((await read('public'))?.courses[0]?.credits).toBe(8);
    await revertToTheEnd(service, second.id, 'dueno@ug.uchile.cl');
    expect((await read('public'))?.courses[0]?.credits).toBe(6);
    expect(await q('select * from public.draft_drift()')).toEqual([]);
  });

  it('a draft without it after it was published: the review says it goes', async () => {
    await toDraft(curriculum(6));
    await publishDraft();
    await q('delete from draft.curriculum');
    expect(await change()).toBe('removed');
  });

  it('only one row, and nobody reads the table but through its functions', async () => {
    await expect(
      q(`insert into public.curriculum (id, document, hash) values (2, '{"courses": []}', 'x')`),
    ).rejects.toThrow(/check/);
    await expect(service('select * from public.curriculum')).rejects.toThrow(/permission denied/);
    for (const role of ['anon', 'authenticated']) {
      await expect(
        db.transaction(async (tx) => {
          await tx.exec(`set local role ${role}`);
          await tx.query('select public.curriculum()');
        }),
      ).rejects.toThrow(/permission denied/);
    }
  });
});
