// What `GET /api/plates/search` accepts and how the web writes it.
import { describe, expect, it } from 'vitest';
import { PLATE_QUERY_WORDS, PlateSearchQuery, plateSearchParams } from '../plateSearch';
import { apiPaths } from '../routes';

describe('a search of plates', () => {
  it('trims the text, splits the books and starts at the cursor', () => {
    expect(
      PlateSearchQuery.parse({
        q: `  nervio ${'x'.repeat(200)}`,
        books: 'netter,rojas',
        cursor: '24',
      }),
    ).toEqual({
      q: `nervio ${'x'.repeat(93)}`,
      books: ['netter', 'rojas'],
      cursor: 24,
      literal: false,
    });
    expect(PlateSearchQuery.parse({})).toEqual({ q: '', books: [], cursor: 0, literal: false });
    expect(PlateSearchQuery.parse({ q: 'conduto', literal: '1' }).literal).toBe(true);
  });

  it('counts the words as the database does, and refuses a text of more than twelve', () => {
    const words = (q: string) => PlateSearchQuery.safeParse({ q }).success;
    expect(words(`n. frénico, rama-cardíaca ${'a.'.repeat(8)}`)).toBe(true);
    expect(words(`n. frénico, rama-cardíaca ${'a.'.repeat(9)}`)).toBe(false);
    expect(words(` ¿? ${'¿'.repeat(50)}`)).toBe(true);
    const twelve = Array.from({ length: 12 }, () => 'aci').join(' ');
    expect(PlateSearchQuery.parse({ q: twelve }).q).toBe(twelve);
    const refused = PlateSearchQuery.safeParse({ q: `${twelve} aci` });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues.map((i) => i.path)).toEqual([['q']]);
    expect(PLATE_QUERY_WORDS).toBe(12);
  });

  it('refuses a book, a subject or a cursor that is not one', () => {
    for (const bad of [
      { books: 'Netter' },
      { books: ',' },
      { subject: 'a b' },
      { cursor: '1e3' },
      { literal: 'true' },
    ]) {
      expect(PlateSearchQuery.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it('the web writes only what it asks for, and a plate travels as it is', () => {
    expect(plateSearchParams({ q: 'nervio' })).toEqual({ q: 'nervio' });
    expect(plateSearchParams({ q: 'conduto', literal: true })).toEqual({
      q: 'conduto',
      literal: '1',
    });
    expect(
      apiPaths.plateSearch({ q: 'n. frénico', books: ['netter'], subject: 'anatomia', cursor: 24 }),
    ).toBe('/api/plates/search?q=n.+fr%C3%A9nico&books=netter&subject=anatomia&cursor=24');
    expect(apiPaths.plate('netter:s-142')).toBe('/api/plates/netter:s-142');
    expect(apiPaths.plateBooks()).toBe('/api/plates/books');
  });
});
