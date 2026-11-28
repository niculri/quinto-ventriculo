// The texts of AnswerTimer.

export const answerTimerStrings = {
  label: 'Tiempo en esta tarjeta',
  clock: (minutes: number, seconds: number) => `${minutes}:${String(seconds).padStart(2, '0')}`,
} as const;
