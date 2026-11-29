// The texts of verdict.

export const verdictStrings = {
  verdict: {
    right: 'Correcta',
    wrong: (letter: string) => `Incorrecta. La correcta es la ${letter}`,
    knew: 'La sabías',
    review: 'Para repasar',
    timedOut: 'Sin responder: se acabó el tiempo',
    timedOutChoice: (letter: string) =>
      `Sin responder: se acabó el tiempo. La correcta es la ${letter}`,
  },
} as const;
