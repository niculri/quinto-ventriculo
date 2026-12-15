// An invented curriculum of a few courses, matching the catalog of importerFixtures, for the importer's tests.
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { manifest } from './importerFixtures';

export const curriculumFixture = () => ({
  $comment: 'Inventada para las pruebas.',
  source: 'Una malla inventada',
  reviewedOn: '2026-01-02',
  internshipNote: null,
  cycles: [{ name: 'Ciclo uno', degree: 'Grado uno', credits: 12, years: [1] }],
  courses: [
    {
      id: 'anatomia-1',
      name: 'Anatomía I',
      code: 'X101',
      credits: 6,
      semester: 1,
      position: 1,
      area: 'basic-sciences',
      requires: [],
    },
    {
      id: 'ingles-1',
      name: 'Inglés I',
      code: null,
      credits: 2,
      semester: 1,
      position: 2,
      area: 'other',
      requires: [],
    },
    {
      id: 'biologia-celular',
      name: 'Biología celular',
      code: 'X201',
      credits: 4,
      semester: 2,
      position: 1,
      area: 'basic-sciences',
      requires: ['anatomia-1'],
      minCredits: 6,
    },
  ],
});

/** A content/ folder with the catalog and `curriculum` as curriculum.json. */
export async function curriculumContent(curriculum: unknown = curriculumFixture()) {
  const folder = await mkdtemp(join(tmpdir(), 'qv-curriculum-'));
  await writeFile(join(folder, 'catalog.json'), JSON.stringify(manifest.catalog));
  await writeFile(join(folder, 'curriculum.json'), JSON.stringify(curriculum));
  return folder;
}
