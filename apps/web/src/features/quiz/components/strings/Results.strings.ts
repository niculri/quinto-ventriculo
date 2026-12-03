// The texts of Results.

import { pointsText, pointsWord } from '../../model/strings/verdict.strings';

export const resultsStrings = {
  results: {
    of: ' de ',
    answered: ' respondidas',
    right: 'buenas',
    wrong: 'malas',
    percent: 'correctas',
    bar: (percent: number) => `${percent} % de respuestas correctas`,
    repeatAll: 'Repetir todo',
    repeatWrong: 'Repetir solo las malas',
    home: 'Volver al inicio',
    stats: 'Estadísticas',
    toReview: 'Para repasar (',
    clean: 'Sin errores. Todas las respuestas fueron correctas.',
    essays: (score: number, points: number) =>
      `En las de desarrollo sacaste ${pointsText(score)} de ${pointsWord(points)} (buena desde el 60 %).`,
  },
} as const;
