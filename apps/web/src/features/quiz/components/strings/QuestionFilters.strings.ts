// The texts of QuestionFilters.

import { pluralGrouped } from '../../../../shared/lib/plural';

export const questionFiltersStrings = {
  units: 'Semana',
  questionsOf: (n: number, total: number) =>
    n === total
      ? pluralGrouped(total, 'pregunta', 'preguntas')
      : `${n.toLocaleString('es-CL')} de ${pluralGrouped(total, 'pregunta', 'preguntas')}`,
} as const;
