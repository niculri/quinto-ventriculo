// Tests which width each page has, and which pages have the right column.
import { describe, expect, it } from 'vitest';
import { pageFrame } from '../frame';

const C = '/semesters/2/courses/anatomia-2';

describe('pageFrame', () => {
  it('what is text to read (help, the legal pages, news) is as a note: its width and the right column', () => {
    for (const path of ['/help', '/privacy', '/terms', '/licenses', '/about', '/news'])
      expect(pageFrame(path), path).toEqual({ width: 'note', rail: true });
    expect(pageFrame('/search')).toEqual({ width: 'note', rail: false });
  });

  it('options are wide; the long one, a deck’s, has its index in the right column', () => {
    for (const path of ['/settings/anki', '/settings/account', '/settings/courses'])
      expect(pageFrame(path), path).toEqual({ width: 'wide', rail: false });
    expect(pageFrame('/settings/deck-options')).toEqual({ width: 'wide', rail: true });
  });

  it('a note has the reading width and the right column; the career is full, with it', () => {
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
