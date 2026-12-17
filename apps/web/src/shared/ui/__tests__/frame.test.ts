// Tests which width each page has, and which pages have the right column.
import { describe, expect, it } from 'vitest';
import { pageFrame } from '../frame';

const C = '/semesters/2/courses/anatomia-2';

describe('pageFrame', () => {
  it('help and legal pages are reading pages, without the right column', () => {
    for (const path of ['/help', '/privacy', '/terms', '/licenses', '/about'])
      expect(pageFrame(path), path).toEqual({ width: 'reading', rail: false });
  });

  it('options, news and search are form pages', () => {
    for (const path of ['/settings/anki', '/settings/account', '/news', '/search'])
      expect(pageFrame(path), path).toEqual({ width: 'form', rail: false });
  });

  it('a note has the note width and the right column; the career is full, with it', () => {
    expect(pageFrame(`${C}/notes/codo`)).toEqual({ width: 'note', rail: true });
    expect(pageFrame('/courses')).toEqual({ width: 'full', rail: true });
  });

  it('the other pages are wide; only the card browser has the right column', () => {
    for (const path of [
      '/home',
      '/plates',
      '/admin/usage',
      '/semesters/2',
      C,
      `${C}/assessments/certamen-3/notes`,
      `${C}/tests/certamen-3/certamenes`,
      `${C}/anki/certamen-3`,
      `${C}/assessments/certamen-3/gymkana`,
      `${C}/anki/certamen-3/stats`,
    ])
      expect(pageFrame(path), path).toEqual({ width: 'wide', rail: false });
    expect(pageFrame(`${C}/anki/certamen-3/cards`)).toEqual({ width: 'wide', rail: true });
  });
});
