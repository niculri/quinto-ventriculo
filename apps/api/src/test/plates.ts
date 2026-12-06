// A made-up «Atlas anatomía» for the API's tests: one book and one plate, whose texts carry `text` so a test can tell
// the published from the draft, and a search that finds the plate when the query is in its label.
import type { PlateDetail, PlateResult } from '@qv/schema/plates';
import type { PlateRepository } from '../ports/plates';

export const PLATE_ID = 'atlas:p-1';

const EMPTY_SEARCH = {
  corrected: null,
  total: 0,
  similar: 0,
  books: [],
  synonyms: null,
  plates: [],
  next: null,
};
export const PLATE_IMAGE = 'plates/0123456789abcdef0123456789abcdef.webp';
export const PLATE_THUMB = 'plates/fedcba9876543210fedcba9876543210.webp';

/** `updating`: a publication is writing the atlas, which answers as with no plates. */
export function testPlates(text: string, updating = false): PlateRepository {
  const mark = {
    id: 0,
    kind: 'label' as const,
    text: `Rótulo ${text}`,
    box: [0.1, 0.1, 0.2, 0.05] as [number, number, number, number],
  };
  const plate: PlateDetail = {
    id: PLATE_ID,
    bookId: 'atlas',
    bookTitle: `Atlas ${text}`,
    bookShortTitle: 'Atlas',
    edition: null,
    plateCode: null,
    printedPage: 1,
    title: `Lámina ${text}`,
    section: null,
    image: { media: PLATE_IMAGE, width: 100, height: 200 },
    thumb: { media: PLATE_THUMB },
    marks: [mark],
    terms: [{ text: mark.text, place: 'label', marks: [0] }],
  };
  const result: PlateResult = {
    id: PLATE_ID,
    bookId: 'atlas',
    plateCode: null,
    printedPage: 1,
    title: plate.title,
    score: 100,
    similar: false,
    width: 100,
    height: 200,
    thumb: { media: PLATE_THUMB },
    marks: [mark],
    hits: [{ text: mark.text, place: 'label', marks: [0] }],
  };
  const shown: PlateRepository = {
    books: () =>
      Promise.resolve([
        {
          id: 'atlas',
          title: plate.bookTitle,
          shortTitle: 'Atlas',
          edition: null,
          language: 'es',
          subject: 'anatomia',
          plateCount: 1,
        },
      ]),
    searchJson: ({ query, after, literal }) => {
      const found = query.length > 0 && mark.text.toLowerCase().includes(query.toLowerCase());
      return Promise.resolve(
        JSON.stringify({
          query,
          corrected: query === 'rotulo' && !literal ? 'rótulo' : null,
          total: found ? 1 : 0,
          similar: 0,
          books: [{ id: 'atlas', count: found ? 1 : 0, similar: 0 }],
          synonyms: null,
          plates: found && after === 0 ? [result] : [],
          next: null,
        }),
      );
    },
    plateJson: (id) => Promise.resolve(id === PLATE_ID ? JSON.stringify(plate) : null),
    updating: () => Promise.resolve(false),
  };
  if (!updating) return shown;
  return {
    books: () => Promise.resolve([]),
    searchJson: ({ query }) =>
      Promise.resolve(JSON.stringify({ ...EMPTY_SEARCH, query, updating: true })),
    plateJson: () => Promise.resolve(null),
    updating: () => Promise.resolve(true),
  };
}
