// The texts of verdict.

/** Points as they are written in Chile: «1,1», «0,35», «2». */
export const pointsText = (n: number) => n.toLocaleString('es-CL', { maximumFractionDigits: 2 });

/** Points with their word: «1 punto», «1,5 puntos». */
export const pointsWord = (n: number) => `${pointsText(n)} ${n === 1 ? 'punto' : 'puntos'}`;

export const verdictStrings = {
  verdict: {
    right: 'Correcta',
    wrong: (letter: string) => `Incorrecta. La correcta es la ${letter}`,
    knew: 'La sabías',
    review: 'Para repasar',
    timedOut: 'Sin responder: se acabó el tiempo',
    essay: (score: number, points: number, percent: number) =>
      `Sacaste ${pointsText(score)} de ${pointsText(points)} (${percent} %)`,
    timedOutChoice: (letter: string) =>
      `Sin responder: se acabó el tiempo. La correcta es la ${letter}`,
  },
} as const;
