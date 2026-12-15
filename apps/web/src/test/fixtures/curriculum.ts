// An invented curriculum of four semesters for the web's tests: courses of the catalog fixture and of their own, one
// without material, and three internships that meet in a knot.
import type { Curriculum, CurriculumCourse } from '@qv/schema/curriculum';

const course = (
  id: string,
  name: string,
  semester: number,
  position: number,
  requires: string[] = [],
  extra: Partial<CurriculumCourse> = {},
): CurriculumCourse => ({
  id,
  name,
  code: `T${String(semester)}${String(position)}`,
  credits: 6,
  semester,
  position,
  area: 'basic-sciences',
  requires,
  ...extra,
});

const NEED = ['fisiologia', 'farmacologia', 'salud-publica'];

export const CURRICULUM: Curriculum = {
  source: 'Una malla inventada para las pruebas',
  reviewedOn: '2026-01-02',
  internshipNote: 'Los internados se ofrecen en ambos semestres.',
  cycles: [
    { name: 'Ciclo básico', degree: 'Bachiller inventado', credits: 36, years: [1] },
    { name: 'Ciclo final', degree: 'Título inventado', credits: 72, years: [2] },
  ],
  courses: [
    course('anatomia-1', 'Anatomía I', 1, 1),
    course('quimica', 'Química', 1, 2),
    course('ingles-1', 'Inglés I', 1, 3, [], { code: null, credits: 2, area: 'other' }),
    course('biologia-celular', 'Biología celular', 2, 1, ['quimica']),
    course('fisica', 'Física', 2, 2),
    course('ingles-2', 'Inglés II', 2, 3, ['ingles-1'], { code: null, credits: 2, area: 'other' }),
    course('fisiologia', 'Fisiología', 3, 1, ['anatomia-1', 'biologia-celular', 'fisica']),
    course('farmacologia', 'Farmacología', 3, 2, ['biologia-celular'], { area: 'clinical' }),
    course('salud-publica', 'Salud pública', 3, 3, [], { area: 'public-health' }),
    course('internado-a', 'Internado A', 4, 1, NEED, { area: 'internships', minCredits: 40 }),
    course('internado-b', 'Internado B', 4, 2, NEED, { area: 'internships', minCredits: 40 }),
    course('internado-c', 'Internado C', 4, 3, NEED, { area: 'internships', minCredits: 40 }),
  ],
};
