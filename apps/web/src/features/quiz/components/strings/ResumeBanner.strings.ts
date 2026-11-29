// The texts of ResumeBanner.

import { formatDate } from '../../../../shared/lib/dates';

export const resumeBannerStrings = {
  cover: {
    resume: {
      region: 'Ronda a medias',
      title: 'Tienes una ronda a medias',
      go: 'Continuar',
      discard: 'Descartar',
      sure: '¿Seguro? Descartar',
      last: (correct: number, answered: number, finishedAt: string) =>
        `Tu última ronda terminada: ${correct} de ${answered} buenas, el ${formatDate(finishedAt)}.`,
    },
  },
} as const;
