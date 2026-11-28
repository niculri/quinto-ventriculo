// The texts of ResultsParts.

import { pluralGrouped } from '../../../../shared/lib/plural';

export const resultsPartsStrings = {
  figures: 'Tus resultados en el Modo CA',
  finished: 'Rondas terminadas',
  answered: 'Estaciones respondidas',
  right: 'Buenas',
  percent: (n: number) => `${n} %`,
  partialRounds: (n: number) => `Se cuentan tus últimas ${pluralGrouped(n, 'ronda', 'rondas')}.`,
  partialAnswers: (n: number) =>
    `Por prioridad, por región y en las que más fallas se cuentan tus últimas ${pluralGrouped(n, 'respuesta', 'respuestas')}.`,
  byPriority: 'Por prioridad',
  byRegion: 'Por región',
  tally: (right: number, answered: number) =>
    `${right.toLocaleString('es-CL')} de ${answered.toLocaleString('es-CL')}`,
  none: 'Sin respuestas',
  hardest: 'Las que más fallas',
  missed: (wrong: number, answered: number) =>
    `${wrong} ${wrong === 1 ? 'mala' : 'malas'} de ${answered}`,
  practice: (n: number) =>
    n === 1 ? 'Hacer una ronda con esta' : `Hacer una ronda con estas ${n}`,
  replaces: 'La ronda a medias se descarta.',
  rounds: 'Tus rondas',
  roundScore: (right: number, answered: number) => `${right} de ${answered} buenas`,
  finishedRound: 'Terminada',
  halfDone: (answered: number, total: number) => `A medias: ${answered} de ${total}`,
  more: 'Ver más rondas',
} as const;
