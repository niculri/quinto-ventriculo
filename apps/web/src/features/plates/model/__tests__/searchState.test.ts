// The search of «Atlas anatomía» as the URL keeps it.
import { describe, expect, it } from 'vitest';
import { queryParams, readQuery, toggleBooks } from '../searchState';

describe('the search in the URL', () => {
  it('reads the text, the books and «as typed»', () => {
    expect(readQuery(new URLSearchParams('q=nervio+vago&book=netter,feneis&literal=1'))).toEqual({
      q: 'nervio vago',
      books: ['netter', 'feneis'],
      literal: true,
    });
    expect(readQuery(new URLSearchParams(''))).toEqual({ q: '', books: [], literal: false });
  });

  it('a book written by hand goes in lower case, once; one that cannot be a book is left out', () => {
    expect(
      readQuery(new URLSearchParams('q=nervio&book=Netter, FENEIS,netter,net ter,-x,,')).books,
    ).toEqual(['netter', 'feneis']);
  });

  it('writes only what is set, the text trimmed, and «as typed» only with a text', () => {
    expect(queryParams({ q: ' nervio ', books: ['netter'], literal: true })).toEqual({
      q: 'nervio',
      book: 'netter',
      literal: '1',
    });
    expect(queryParams({ q: '', books: [], literal: true })).toEqual({});
  });

  it('a book is kept or let go', () => {
    expect(toggleBooks(['netter'], ['feneis'])).toEqual(['netter', 'feneis']);
    expect(toggleBooks(['netter', 'feneis'], ['netter'])).toEqual(['feneis']);
    expect(toggleBooks(['netter'], ['a1', 'a2'])).toEqual(['netter', 'a1', 'a2']);
    expect(toggleBooks(['a2', 'netter'], ['a1', 'a2'])).toEqual(['netter']);
  });
});
