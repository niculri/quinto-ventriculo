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
  kind: 'Tipo de pregunta',
  kindChoice: { all: 'Todas', choice: 'Alternativas', essay: 'Desarrollo' },
  seconds: 'Tiempo por pregunta',
  essaysNoTime: 'Las preguntas de desarrollo no llevan tiempo.',
  noTime: 'Sin tiempo',
  secondsN: (n: number) => `${n} segundos`,
} as const;
