// Texts of CourseCard.
import type { CurriculumStatus } from '../../model/status';

const STATUS_NAMES: Record<CurriculumStatus, string> = {
  passed: 'pasado',
  studying: 'cursando',
  new: 'nuevo',
};

export const courseCardStrings = {
  card: (name: string, semester: string, facts: string, state: string | null) =>
    `${name}, ${semester}, ${facts}${state ? `. ${state}` : ''}`,
  blocked: 'Aún no lo puedes tomar',
  available: 'Lo puedes tomar',
  square: (name: string, status: CurriculumStatus) =>
    `${name}: ${STATUS_NAMES[status]}. Toca para cambiar`,
  details: (name: string) => `Ver detalle de ${name}`,
  statusOf: (status: CurriculumStatus) => STATUS_NAMES[status],
} as const;
