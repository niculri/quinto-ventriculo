// The texts of ResultsParts.

export const resultsPartsStrings = {
  finished: 'Rondas terminadas',
  right: 'Buenas',
  percent: (n: number) => `${n} %`,
  tally: (right: number, answered: number) =>
    `${right.toLocaleString('es-CL')} de ${answered.toLocaleString('es-CL')}`,
  none: 'Sin respuestas',
  hardest: 'Las que más fallas',
  missed: (wrong: number, answered: number) =>
    `${wrong} ${wrong === 1 ? 'mala' : 'malas'} de ${answered}`,
  replaces: 'La ronda a medias se descarta.',
  rounds: 'Tus rondas',
  roundScore: (right: number, answered: number) => `${right} de ${answered} buenas`,
  finishedRound: 'Terminada',
  halfDone: (answered: number, total: number) => `A medias: ${answered} de ${total}`,
  more: 'Ver más rondas',
} as const;
