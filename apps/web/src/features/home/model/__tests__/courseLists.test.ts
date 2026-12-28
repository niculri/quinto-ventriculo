// Tests the three lists of «Tus ramos» in «Opciones» and the preferences with the changes not saved yet.
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../../../test/fixtures/catalog';
import { courseLists, withStatuses } from '../courseLists';

const none = {
  semester: 2 as number | null,
  addedCourses: [] as string[],
  removedCourses: [] as string[],
  completedCourses: [] as string[],
  takingCourses: null,
};
const ids = (r: ReturnType<typeof courseLists>) => ({
  studying: r.studying.map((c) => c.id),
  completed: r.completed.map((c) => c.id),
  out: r.out.map((c) => c.id),
});

describe('the lists of «Tus ramos» in «Opciones»', () => {
  it('«Estudiando» is the home page’s, with and without material; the others in the order they were marked', () => {
    const r = courseLists(
      CATALOG,
      { ...none, completedCourses: ['fisica', 'anatomia-1'], removedCourses: ['biologia-celular'] },
      new Set(['anatomia-1']),
    );
    expect(ids(r)).toEqual({
      studying: [],
      completed: ['fisica', 'anatomia-1'],
      out: ['biologia-celular'],
    });
    expect(ids(courseLists(CATALOG, none, new Set(['anatomia-1'])))).toEqual({
      studying: ['anatomia-1', 'biologia-celular', 'fisica'],
      completed: [],
      out: [],
    });
  });

  it('an id that is not in the catalog, or repeated, or in two lists, shows once where it counts', () => {
    const r = courseLists(
      CATALOG,
      {
        ...none,
        semester: null,
        completedCourses: ['ramo-viejo', 'fisica', 'fisica', 'anatomia-1'],
        removedCourses: ['anatomia-1'],
      },
      new Set(),
    );
    expect(ids(r)).toEqual({ studying: [], completed: ['fisica'], out: ['anatomia-1'] });
  });

  it('the changes over the saved preferences; one that is already so changes nothing', () => {
    expect(withStatuses(none, new Map([['fisica', 'studying']]))).toBe(none);
    expect(
      withStatuses(
        none,
        new Map([
          ['fisica', 'completed'],
          ['anatomia-1', 'out'],
        ]),
      ),
    ).toEqual({ ...none, completedCourses: ['fisica'], removedCourses: ['anatomia-1'] });
  });
});
