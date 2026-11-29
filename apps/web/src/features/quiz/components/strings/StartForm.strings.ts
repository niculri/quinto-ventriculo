// The texts of StartForm.

import { plural, pluralGrouped } from '../../../../shared/lib/plural';

const questions = (n: number) => plural(n, 'pregunta', 'preguntas');
const chosen = (n: number) => pluralGrouped(n, 'pregunta elegida', 'preguntas elegidas');

export const startFormStrings = {
  questions,
  cover: {
    start: 'Comenzar',
    startOther: 'Empezar otra',
    replaces: 'La ronda a medias se descarta.',
    stats: 'Estadísticas',
    chosen,
    chosenOf: (n: number, of: number) => `${n.toLocaleString('es-CL')} de ${chosen(of)}`,
    none: 'Ninguna pregunta con lo elegido.',
    unknown: 'No se pudo leer lo que ya respondiste.',
  },
} as const;
