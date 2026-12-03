// The texts of EssayAnswer.

import { pointsText, pointsWord } from '../../model/strings/verdict.strings';

export const essayAnswerStrings = {
  worth: (points: number) => `Vale ${pointsWord(points)}`,
  yours: 'Tu respuesta',
  hint: 'Escribe tu respuesta o piénsala, y pide la pauta',
  reveal: 'Ver pauta',
  model: 'Respuesta modelo',
  rubric: 'Pauta: marca lo que pusiste',
  part: (part: string) => `${part})`,
  points: (points: number) => `${pointsText(points)} pts`,
  marked: (score: number, points: number) =>
    `Marcaste ${pointsText(score)} de ${pointsWord(points)}`,
  criterion: (n: number, text: string) => `${n}. ${text}`,
  done: 'Listo',
} as const;
