// Reads content/curriculum.json, checks it with zod and against the catalog, and gives it with its hash.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogManifest } from '../manifest/schemas';
import { Curriculum, curriculumCatalogProblems } from '@qv/schema/curriculum';
import { hash } from '../bundle/hash';
import { ImportError } from '../ImportError';

const CURRICULUM_FILE = 'curriculum.json';

export interface BuiltCurriculum {
  curriculum: Curriculum;
  hash: string;
}

async function readJson(file: string): Promise<unknown> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    throw new ImportError('material', `No se pudo leer ${file}.`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ImportError('material', `${file} no es JSON.`);
  }
}

export async function readCurriculum(content: string): Promise<BuiltCurriculum> {
  const file = join(content, CURRICULUM_FILE);
  const parsed = Curriculum.safeParse(await readJson(file));
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new ImportError('material', `${file} no es una malla válida:\n  ${issues.join('\n  ')}`);
  }
  const catalog = CatalogManifest.parse(await readJson(join(content, 'catalog.json')));
  const problems = curriculumCatalogProblems(
    parsed.data,
    catalog.courses.map((c) => c.id),
  );
  if (problems.length) {
    throw new ImportError(
      'material',
      `${file} no calza con catalog.json:\n  ${problems.slice(0, 5).join('\n  ')}`,
    );
  }
  return { curriculum: parsed.data, hash: hash(parsed.data) };
}
