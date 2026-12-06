// Builds what the content database takes of «Atlas anatomía»: each plate with its images keyed by their content
// (`plates/<hash>.webp`), a hash per plate, book and vocabulary, and the images to upload.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ExportedPlate, PlateVocabulary } from '@qv/schema/plates';
import { hash } from '../bundle/hash';
import { ImportError } from '../ImportError';
import type { ProcessedImage } from '../media/images';
import type { PlatesSource } from './readPlates';
import type { ImportedPlate, ImportedVocabulary, PlatesBundle } from './types';

export interface BuiltPlates {
  bundle: PlatesBundle;
  media: Map<string, ProcessedImage>;
}

/** Hashes the file once; its bytes are read again only if it has to be uploaded. */
async function imageOf(path: string, width: number, height: number): Promise<ProcessedImage> {
  let data: Buffer;
  try {
    data = await readFile(path);
  } catch {
    throw new ImportError('material', `Falta la imagen ${path}.`);
  }
  const key = `plates/${createHash('sha256').update(data).digest('hex').slice(0, 32)}.webp`;
  return { key, width, height, contentType: 'image/webp', read: () => readFile(path) };
}

function vocabularyOf(id: string, v: PlateVocabulary): ImportedVocabulary {
  const record = {
    id,
    abbreviations: v.abbreviations,
    synonyms: v.synonyms,
    optional: v.optional,
    exclusive: v.exclusive,
    qualifiers: v.dropQualifiers,
    acronyms: v.acronyms,
    known: v.known,
    functionWords: v.functionWords,
    distinctive: v.distinctive,
    related: v.related,
  };
  return { ...record, hash: hash(record) };
}

async function plateOf(
  p: ExportedPlate,
  folder: string,
  media: Map<string, ProcessedImage>,
): Promise<ImportedPlate> {
  const { width, height } = p.image;
  const full = await imageOf(join(folder, p.image.full), width, height);
  const thumb = await imageOf(join(folder, p.image.thumb), width, height);
  media.set(full.key, full);
  media.set(thumb.key, thumb);
  const record = {
    id: p.id,
    bookId: p.book,
    slug: p.slug,
    plateCode: p.plateCode,
    printedPage: p.printedPage,
    pdfPage: p.pdfPage,
    title: p.title,
    section: p.section,
    imageKey: full.key,
    thumbKey: thumb.key,
    width,
    height,
    marks: p.marks,
    terms: p.terms.map(({ where, ...t }) => ({ ...t, place: where })),
  };
  return { ...record, hash: hash(record) };
}

export async function buildPlates(source: PlatesSource): Promise<BuiltPlates> {
  const media = new Map<string, ProcessedImage>();
  const plates: ImportedPlate[] = [];
  const books = source.files.map(({ book }, position) => {
    const record = {
      id: book.id,
      title: book.title,
      shortTitle: book.short,
      edition: book.edition,
      language: book.language,
      subject: book.subject,
      position,
    };
    return { ...record, hash: hash(record) };
  });
  for (const file of source.files) {
    for (const p of file.plates) plates.push(await plateOf(p, source.folder, media));
  }
  return {
    bundle: { books, vocabulary: vocabularyOf(source.manifest.id, source.vocabulary), plates },
    media,
  };
}
