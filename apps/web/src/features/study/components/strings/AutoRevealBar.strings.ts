// Copy for the optional auto-reveal countdown bar in StudyCardArea (D9).

export const autoRevealBarStrings = {
  seconds: (s: number) => `${s} s`,
  remainingLabel: (s: number) => `Respuesta automática en ${s} s`,
} as const;
