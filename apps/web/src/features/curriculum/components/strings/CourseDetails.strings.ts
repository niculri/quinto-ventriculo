// Texts of CourseDetails.
import { plural } from '../../../../shared/lib/plural';
import type { CurriculumStatus } from '../../model/status';

export const courseDetailsStrings = {
  facts: (semester: string, credits: string) => `${semester} · ${credits}`,
  statusLabel: 'Tu avance en este ramo',
  statuses: [
    { value: 'passed', label: '✓ Pasado' },
    { value: 'studying', label: 'Cursando' },
    { value: 'new', label: 'Nuevo' },
  ] satisfies { value: CurriculumStatus; label: string }[],
  canTake: 'Lo puedes tomar.',
  passedNote: 'Ya lo pasaste.',
  studyingNote: 'Lo estás cursando.',
  missingTitle: 'Para tomarlo te falta',
  missingCourse: (name: string, studying: boolean) =>
    studying ? `${name} (lo estás cursando)` : name,
  missingCredits: (need: number, have: number) =>
    `${String(need)} créditos aprobados (llevas ${String(have)})`,
  missingSemester: (semester: string) => `Llegar al ${semester}`,
  requiresTitle: 'Necesitas antes',
  opensTitle: 'Abre',
  none: 'Ninguno.',
  chain: (before: number, after: number) =>
    `En toda la cadena: ${plural(before, 'ramo', 'ramos')} antes y ${plural(after, 'ramo', 'ramos')} después.`,
  minCredits: (n: number) => `Pide además ${String(n)} créditos aprobados.`,
  open: 'Ver el ramo',
} as const;
