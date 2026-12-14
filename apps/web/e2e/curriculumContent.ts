// The content of the demo server of e2e/curriculum.spec.ts: the e2e content with an invented curriculum published, of
// the four courses of the test catalog and some of its own (the other servers stay without one). Run before it starts.
import { cpSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Curriculum, CurriculumCourse } from '@qv/schema/curriculum';

const [from, to] = process.argv.slice(2);
if (!from || !to) throw new Error('Usage: curriculumContent.ts <content folder> <new folder>');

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
  code: `E2E${String(semester)}${String(position)}`,
  credits: 6,
  semester,
  position,
  area: 'basic-sciences',
  requires,
  ...extra,
});

const BEFORE_INTERNSHIPS = ['fisiologia', 'farmacologia', 'salud-publica'];
const internship = (id: string, name: string, position: number) =>
  course(id, name, 4, position, BEFORE_INTERNSHIPS, { area: 'internships', minCredits: 60 });

const E2E_CURRICULUM: Curriculum = {
  source: 'Malla inventada para las pruebas de extremo a extremo',
  reviewedOn: '2026-01-02',
  internshipNote: 'Los internados se ofrecen en ambos semestres.',
  cycles: [
    { name: 'Ciclo básico', degree: 'Bachiller de prueba', credits: 48, years: [1] },
    { name: 'Ciclo final', degree: 'Título de prueba', credits: 96, years: [2] },
  ],
  courses: [
    course('anatomia-1', 'Anatomía I', 1, 1),
    course('quimica', 'Química', 1, 2),
    course('ingles-1', 'Inglés I', 1, 3, [], { code: null, credits: 2, area: 'other' }),
    course('biologia-celular', 'Biología celular', 2, 1, ['quimica']),
    course('fisica', 'Física', 2, 2),
    course('anatomia-2', 'Anatomía II', 2, 3, ['anatomia-1']),
    course('ingles-2', 'Inglés II', 2, 4, ['ingles-1'], { code: null, credits: 2, area: 'other' }),
    course('fisiologia', 'Fisiología', 3, 1, ['anatomia-2', 'biologia-celular', 'fisica']),
    course('farmacologia', 'Farmacología', 3, 2, ['biologia-celular'], { area: 'clinical' }),
    course('salud-publica', 'Salud pública', 3, 3, [], { area: 'public-health' }),
    course('formacion-general-1', 'Formación general I', 3, 4, [], {
      code: null,
      credits: 2,
      area: 'other',
    }),
    internship('internado-a', 'Internado de prueba A', 1),
    internship('internado-b', 'Internado de prueba B', 2),
    internship('internado-c', 'Internado de prueba C', 3),
  ],
};

rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
writeFileSync(join(to, 'curriculum.json'), `${JSON.stringify(E2E_CURRICULUM, null, 2)}\n`);
