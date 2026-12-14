// An invented curriculum of two courses for the API's tests; `source` tells the published one from the draft's.
import type { Curriculum } from '@qv/schema/curriculum';

export const testCurriculum = (source: string): Curriculum => ({
  source,
  reviewedOn: '2026-01-02',
  internshipNote: null,
  cycles: [{ name: 'Ciclo', degree: 'Grado', credits: 10, years: [1] }],
  courses: [
    {
      id: 'anatomia-2',
      name: 'Anatomía II',
      code: 'X1',
      credits: 6,
      semester: 1,
      position: 1,
      area: 'basic-sciences',
      requires: [],
    },
    {
      id: 'fisica',
      name: 'Física',
      code: 'X2',
      credits: 4,
      semester: 2,
      position: 1,
      area: 'basic-sciences',
      requires: ['anatomia-2'],
    },
  ],
});
