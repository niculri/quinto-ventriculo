// What the importer takes as the curriculum: valid, matching the catalog, and with a hash that only its content moves.
import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { curriculumContent, curriculumFixture } from '../../test/curriculumFixtures';
import { readCurriculum } from '../readCurriculum';

let folder = '';
afterEach(() => rm(folder, { recursive: true, force: true }));

describe('readCurriculum', () => {
  it('reads it without its comment, with a hash', async () => {
    folder = await curriculumContent();
    const built = await readCurriculum(folder);
    expect(built.curriculum).not.toHaveProperty('$comment');
    expect(built.curriculum.courses.map((c) => c.id)).toEqual([
      'anatomia-1',
      'ingles-1',
      'biologia-celular',
    ]);
    expect(built.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('the same curriculum with its keys in another order has the same hash', async () => {
    folder = await curriculumContent();
    const first = await readCurriculum(folder);
    const { courses, ...rest } = curriculumFixture();
    await writeFile(join(folder, 'curriculum.json'), JSON.stringify({ courses, ...rest }));
    expect((await readCurriculum(folder)).hash).toBe(first.hash);
  });

  it('refuses one that is not valid or does not match the catalog, as material to fix', async () => {
    const backwards = curriculumFixture();
    backwards.courses[0]!.requires = ['biologia-celular'];
    folder = await curriculumContent(backwards);
    const invalid = readCurriculum(folder);
    await expect(invalid).rejects.toMatchObject({ kind: 'material' });
    await expect(invalid).rejects.toThrow(
      /no es una malla válida:\n {2}courses: anatomia-1 requires/,
    );
    await rm(folder, { recursive: true, force: true });
    const missing = curriculumFixture();
    missing.courses.pop();
    folder = await curriculumContent(missing);
    const unmatched = readCurriculum(folder);
    await expect(unmatched).rejects.toMatchObject({ kind: 'material' });
    await expect(unmatched).rejects.toThrow(
      'biologia-celular of the catalog is not in the curriculum',
    );
  });

  it('a file that is missing or is not JSON', async () => {
    folder = await curriculumContent();
    await writeFile(join(folder, 'curriculum.json'), '{');
    await expect(readCurriculum(folder)).rejects.toThrow(/no es JSON/);
    await rm(join(folder, 'curriculum.json'));
    await expect(readCurriculum(folder)).rejects.toThrow(/No se pudo leer/);
  });
});
