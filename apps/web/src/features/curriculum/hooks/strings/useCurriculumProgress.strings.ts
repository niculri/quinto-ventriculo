// Texts of useCurriculumProgress.
import type { CurriculumStatus } from '../../model/status';

const STATUS: Record<CurriculumStatus, string> = {
  passed: 'pasado',
  studying: 'cursando',
  new: 'nuevo',
};

export const useCurriculumProgressStrings = {
  one: (name: string, to: CurriculumStatus) => `${name}: ${STATUS[to]}.`,
  group: (label: string, to: CurriculumStatus) =>
    to === 'new' ? `${label}: todo nuevo.` : `${label}: todo ${STATUS[to]}.`,
  leftToday: ' Salió de «Hoy» y de «Tus ramos».',
} as const;
