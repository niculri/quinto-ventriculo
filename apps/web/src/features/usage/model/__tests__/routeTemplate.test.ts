// Tests routeTemplate: strips slugs and IDs into safe anonymous route templates.
import { describe, expect, it } from 'vitest';
import { routeTemplate } from '../routeTemplate';

describe('routeTemplate', () => {
  it('normalizes known static, course, admin, settings and unknown paths without slugs', () => {
    expect(routeTemplate('/')).toBe('/');
    expect(routeTemplate('/home?x=1')).toBe('/home');
    expect(routeTemplate('/plates')).toBe('/plates');
    expect(routeTemplate('/admin/usage')).toBe('/admin/:section');
    expect(routeTemplate('/settings/deck-options')).toBe('/settings/:section');
    expect(routeTemplate('/semesters/2')).toBe('/semesters/:n');
    expect(routeTemplate('/semesters/2/courses/anatomia-2')).toBe('/semesters/:n/courses/:course');
    expect(routeTemplate('/semesters/2/courses/anatomia-2/notes/codo')).toBe(
      '/semesters/:n/courses/:course/notes/:note',
    );
    expect(routeTemplate('/semesters/2/courses/anatomia-2/tests/c3/test-1/pautas')).toBe(
      '/semesters/:n/courses/:course/tests/:test',
    );
    expect(routeTemplate('/semesters/2/courses/anatomia-2/assessments/c3/gymkana/write')).toBe(
      '/semesters/:n/courses/:course/gymkana/write',
    );
    expect(routeTemplate('/semesters/2/courses/anatomia-2/assessments/c3/gymkana')).toBe(
      '/semesters/:n/courses/:course/gymkana',
    );
    expect(routeTemplate('/semesters/2/courses/anatomia-2/anki/c3/study')).toBe(
      '/semesters/:n/courses/:course/anki/study',
    );
    expect(routeTemplate('/semesters/2/courses/anatomia-2/anki/c3/review')).toBe(
      '/semesters/:n/courses/:course/anki/review',
    );
    expect(routeTemplate('/semesters/2/courses/anatomia-2/anki/c3')).toBe(
      '/semesters/:n/courses/:course/anki',
    );
    expect(routeTemplate('/semesters/2/courses/anatomia-2/assessments/c3/notes')).toBe(
      '/semesters/:n/courses/:course/other',
    );
    expect(routeTemplate('/algo-inventado/123')).toBe('/other');
  });
});
