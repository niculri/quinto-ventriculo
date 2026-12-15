// The names of the curriculum's semesters, years, areas, credits and courses.
import { describe, expect, it } from 'vitest';
import {
  CURRICULUM_AREAS,
  areaName,
  coursesText,
  creditsText,
  semesterName,
  yearName,
} from '../names';

describe('the names', () => {
  it('of semesters and years', () => {
    expect([1, 2, 3, 4].map(semesterName)).toEqual([
      '1.er semestre',
      '2.º semestre',
      '3.er semestre',
      '4.º semestre',
    ]);
    expect([yearName(1), yearName(7), yearName(8)]).toEqual(['Primer año', 'Séptimo año', 'Año 8']);
  });

  it('of areas, credits and courses', () => {
    expect(CURRICULUM_AREAS.map(areaName)).toHaveLength(6);
    expect([creditsText(1), creditsText(6), coursesText(1), coursesText(7)]).toEqual([
      '1 crédito',
      '6 créditos',
      '1 ramo',
      '7 ramos',
    ]);
  });
});
