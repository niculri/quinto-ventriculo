// The texts of RoundOptions.

export const roundOptionsStrings = {
  count: 'Preguntas por ronda',
  all: 'Todas',
  only: 'Cuáles preguntas',
  onlyChoice: {
    all: 'Todas',
    unseen: 'Las que no he respondido',
    wrong: 'Las que fallé alguna vez',
    wrongLast: 'Las que fallé la última vez',
  },
  seconds: 'Tiempo por pregunta',
  noTime: 'Sin tiempo',
  secondsN: (n: number) => `${n} segundos`,
} as const;
