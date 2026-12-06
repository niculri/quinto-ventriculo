// What the importer sends of «Atlas anatomía»: the books, the vocabulary and each plate with its terms, as the content
// database's functions take them.
import type { ExportedTerm, PlateMark } from '@qv/schema/plates';

interface ImportedPlateBook {
  id: string;
  title: string;
  shortTitle: string;
  edition: string | null;
  language: string;
  subject: string;
  position: number;
  hash: string;
}

export interface ImportedVocabulary {
  id: string;
  abbreviations: Record<string, string>;
  synonyms: [string, string][];
  optional: string[];
  exclusive: string[][];
  qualifiers: string[];
  acronyms: Record<string, string[]>;
  known: string[];
  functionWords: string[];
  distinctive: string[];
  related: Record<string, string[]>;
  hash: string;
}

type ImportedPlateTerm = Omit<ExportedTerm, 'where'> & { place: ExportedTerm['where'] };

export interface ImportedPlate {
  id: string;
  bookId: string;
  slug: string;
  plateCode: string | null;
  printedPage: number | null;
  pdfPage: number;
  title: string | null;
  section: string | null;
  imageKey: string;
  thumbKey: string;
  width: number;
  height: number;
  marks: PlateMark[];
  terms: ImportedPlateTerm[];
  hash: string;
}

export interface PlatesBundle {
  books: ImportedPlateBook[];
  vocabulary: ImportedVocabulary;
  plates: ImportedPlate[];
}

/** What a save of the plates did. */
export interface PlatesReport {
  changed: string[];
  unchanged: number;
  removed: number;
  booksRemoved: number;
  catalogChanged: boolean;
  termsRefreshed: number;
  mediaUploaded: number;
  mediaExisting: number;
}

export const emptyPlatesReport = (): PlatesReport => ({
  changed: [],
  unchanged: 0,
  removed: 0,
  booksRemoved: 0,
  catalogChanged: false,
  termsRefreshed: 0,
  mediaUploaded: 0,
  mediaExisting: 0,
});
