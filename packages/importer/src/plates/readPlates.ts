// Reads the manifest of «Atlas anatomía», its vocabulary and the export of every book it names, each checked with zod
// before anything is built.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { z } from 'zod';
import { ExportedBookFile, PlateVocabulary, PlatesManifest } from '@qv/schema/plates';
import { ImportError } from '../ImportError';

export const PLATES_MANIFEST = 'plates/atlas-anatomia.json';

export interface PlatesSource {
  manifest: PlatesManifest;
  vocabulary: PlateVocabulary;
  files: ExportedBookFile[];
  /** Where the exported images are. */
  folder: string;
}

async function readJson(file: string, kind: 'manifest' | 'material'): Promise<unknown> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    throw new ImportError(kind, `No se pudo leer ${file}.`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ImportError(kind, `${file} no es JSON.`);
  }
}

function parsed<T>(
  schema: z.ZodType<T>,
  value: unknown,
  file: string,
  kind: 'manifest' | 'material',
): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const issues = r.error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`)
    .join('; ');
  throw new ImportError(kind, `${file} no es válido: ${issues}`);
}

/** `content`: the content folder; `root`: the material folder, which `exportDir` is relative to. */
export async function readPlates(content: string, root: string): Promise<PlatesSource> {
  const manifestFile = join(content, PLATES_MANIFEST);
  const manifest = parsed(
    PlatesManifest,
    await readJson(manifestFile, 'manifest'),
    manifestFile,
    'manifest',
  );
  const vocabularyFile = join(content, 'plates', manifest.synonyms);
  const vocabulary = parsed(
    PlateVocabulary,
    await readJson(vocabularyFile, 'manifest'),
    vocabularyFile,
    'manifest',
  );
  const folder = join(root, manifest.exportDir);
  const files: ExportedBookFile[] = [];
  for (const book of manifest.books) {
    const file = join(folder, `${book}.json`);
    const f = parsed(ExportedBookFile, await readJson(file, 'material'), file, 'material');
    if (f.book.id !== book)
      throw new ImportError('material', `${file} es del libro ${f.book.id}, no de ${book}.`);
    files.push(f);
  }
  return { manifest, vocabulary, files, folder };
}
