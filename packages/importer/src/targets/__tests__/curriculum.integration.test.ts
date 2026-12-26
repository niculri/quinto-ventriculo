// Writing the curriculum: the dry-run file only when it changed, and the draft through save_curriculum().
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readCurriculum } from '../../curriculum/readCurriculum';
import { curriculumContent } from '../../test/curriculumFixtures';
import { saveCurriculumToDatabase, saveCurriculumToFolder } from '../curriculum';

const folders: string[] = [];
afterEach(async () => {
  for (const f of folders.splice(0)) await rm(f, { recursive: true, force: true });
});

const built = async () => {
  const content = await curriculumContent();
  folders.push(content);
  return readCurriculum(content);
};

describe('the curriculum in the dry-run folder', () => {
  it('writes curriculum.json, and again only when it changed', async () => {
    const out = await mkdtemp(join(tmpdir(), 'qv-out-'));
    folders.push(out);
    const b = await built();
    expect(await saveCurriculumToFolder(join(out, 'sub'), b)).toBe(true);
    expect(JSON.parse(await readFile(join(out, 'sub', 'curriculum.json'), 'utf8'))).toEqual(
      b.curriculum,
    );
    expect(await saveCurriculumToFolder(join(out, 'sub'), b)).toBe(false);
  });
});

describe('the curriculum in the draft', () => {
  it('sends it with its hash and says whether it changed', async () => {
    const b = await built();
    const calls: unknown[] = [];
    const db = {
      rpc: (fn: string, args: Record<string, unknown>) => {
        calls.push({ fn, args });
        return Promise.resolve({ data: true, error: null });
      },
    };
    expect(await saveCurriculumToDatabase(db, b)).toBe(true);
    expect(calls).toEqual([
      { fn: 'save_curriculum', args: { document: b.curriculum, hash: b.hash } },
    ]);
  });

  it('a refusal of the database is an error of the cloud', async () => {
    const db = { rpc: () => Promise.resolve({ data: null, error: { message: 'sin permiso' } }) };
    await expect(saveCurriculumToDatabase(db, await built())).rejects.toMatchObject({
      kind: 'cloud',
      message: 'save_curriculum: sin permiso',
    });
  });
});
