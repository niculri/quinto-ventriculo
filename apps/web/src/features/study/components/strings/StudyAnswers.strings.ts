// The texts of StudyAnswers.

export const studyAnswersStrings = {
  ratingLabel: (label: string, interval: string) => `${label} (${interval})`,
  ratingTitle: (label: string, key: string) => `${label} (${key})`,
  showAnswerTitle: 'Mostrar respuesta (Espacio / Enter)',
  goodKeyTwo: '2 · Espacio',
  goodKeyFour: '3 · Espacio',
} as const;
