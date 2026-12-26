// The curriculum migration on a content database as production has it: the publication online can still be undone and
// leaves public as it was, and after it a curriculum can be imported and published.
import type { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { CloudTarget, saveCurriculumToDatabase } from '@qv/importer';
import type { MediaStore } from '@qv/importer';
import { BC, article, everything, serviceRpc } from '../helpers/importFixtures';
import { saveParts } from '../helpers/content';
import { queriesOn } from '../helpers/queries';
import { publishToTheEnd, revertToTheEnd } from '../helpers/releases';
import { applyMigration, closeAfterEachTest, createDatabase } from '../pglite';

closeAfterEachTest();

const MIGRATION = '20261213000000_curriculum.sql';

let db: PGlite;
const store: MediaStore = { has: async () => true, put: async () => {} };
const published = new CloudTarget({ db: serviceRpc(() => db, []), store });
const draft = new CloudTarget({ db: serviceRpc(() => db, [], 'draft'), store });
const { q, service } = queriesOn(() => db);

async function publish() {
  const fp = (await service<{ r: string }>('select public.release_fingerprint() as r'))[0]!.r;
  for (const mark of ['phone', 'answers']) {
    await service('select public.set_release_mark($1, $2, true, $3)', [fp, mark, 'dueño']);
  }
  return (await publishToTheEnd(service, {
    fingerprint: fp,
    title: 'Biología celular · Certamen 2',
    schemaVersion: 1,
    checks: { blocking: 0, ready: true, warnings: [] },
    by: 'dueno@ug.uchile.cl',
  })) as { id: number };
}

const noteHash = async () =>
  (await q<{ hash: string }>(`select hash from public.notes where id = 'AP-BC-C2-08'`))[0]?.hash;

beforeEach(async () => {
  db = await createDatabase('content', [], MIGRATION);
  await saveParts(published, everything());
  await service('select public.reset_draft()');
  const p = everything();
  p.notes[0] = article('AP-BC-C2-08', BC, 'Transcripción corregida', 1);
  await saveParts(draft, p);
});

describe('the publication online, after the curriculum migration', () => {
  it('can still be undone, and undoing it leaves public as it was before it', async () => {
    const before = await noteHash();
    const { id } = await publish();
    expect(await noteHash()).not.toBe(before);
    await applyMigration(db, 'content', MIGRATION);
    await revertToTheEnd(service, id, 'dueno@ug.uchile.cl');
    expect(await noteHash()).toBe(before);
    expect(await q('select status from public.releases')).toEqual([{ status: 'reverted' }]);
    expect(await q('select * from public.draft_drift()')).toEqual([]);
  });

  it('and then a curriculum goes to the draft and is published like everything else', async () => {
    await publish();
    await applyMigration(db, 'content', MIGRATION);
    const curriculum = {
      source: 'Una malla inventada',
      reviewedOn: '2026-01-02',
      internshipNote: null,
      cycles: [],
      courses: [
        {
          id: 'anatomia-1',
          name: 'Anatomía I',
          code: 'X101',
          credits: 6,
          semester: 1,
          position: 1,
          area: 'basic-sciences' as const,
          requires: [],
        },
      ],
    };
    await saveCurriculumToDatabase(
      serviceRpc(() => db, [], 'draft'),
      { curriculum, hash: 'h1' },
    );
    await publish();
    const r = await service<{ r: { source: string } | null }>('select public.curriculum() as r');
    expect(r[0]!.r?.source).toBe('Una malla inventada');
  });
});
