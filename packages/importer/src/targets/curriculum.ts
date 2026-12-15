// Where the curriculum is written: `<folder>/curriculum.json` in the dry run, or save_curriculum() in the draft.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BuiltCurriculum } from '../curriculum/readCurriculum';
import { ImportError } from '../ImportError';
import type { ContentDatabase, ContentSchema } from './contentDatabase';

/** Whether it changed (and was written). */
export async function saveCurriculumToFolder(
  folder: string,
  built: BuiltCurriculum,
): Promise<boolean> {
  const file = join(folder, 'curriculum.json');
  const text = JSON.stringify(built.curriculum);
  const before = await readFile(file, 'utf8').catch(() => null);
  if (before === text) return false;
  await mkdir(folder, { recursive: true });
  await writeFile(file, text);
  return true;
}

export async function saveCurriculumToDatabase(
  db: ContentDatabase<ContentSchema>,
  built: BuiltCurriculum,
): Promise<boolean> {
  const r = await db.rpc('save_curriculum', { document: built.curriculum, hash: built.hash });
  if (r.error) throw new ImportError('cloud', `save_curriculum: ${r.error.message}`);
  return r.data === true;
}
