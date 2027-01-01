// The texts of ReviewScreen.

export const reviewScreenStrings = {
  answer: 'Responder',
  showAnswer: 'Mostrar respuesta',
  showAnswerTitle: 'Mostrar respuesta (Espacio / Enter)',
  againTitle: (label: string) => `${label} (1)`,
  goodTitle: (label: string) => `${label} (2 · Espacio)`,
  corrected: 'Corregida',
  correctedTitle: 'Esta tarjeta se corrigió desde la última vez que la viste',
} as const;
