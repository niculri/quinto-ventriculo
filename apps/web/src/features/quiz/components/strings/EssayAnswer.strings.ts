// The texts of EssayAnswer.

import { pointsText } from '../../model/strings/verdict.strings';

export const essayAnswerStrings = {
  worth: (points: number) => `Vale ${pointsText(points)} ${points === 1 ? 'punto' : 'puntos'}`,
  yours: 'Tu respuesta',
  hint: 'Escribe tu respuesta o piénsala, y pide la pauta',
  reveal: 'Ver pauta',
  model: 'Respuesta modelo',
  rubric: 'Pauta: marca lo que pusiste',
  part: (part: string) => `${part})`,
  points: (points: number) => `${pointsText(points)} pts`,
  marked: (score: number, points: number) =>
    `Marcaste ${pointsText(score)} de ${pointsText(points)} ${points === 1 ? 'punto' : 'puntos'}`,
  criterion: (n: number, text: string) => `${n}. ${text}`,
  done: 'Listo',
} as const;
