// The texts of QuizStatsPage.

export const quizStatsPageStrings = {
  title: 'Estadísticas',
  home: 'Inicio',
  tabTitle: (quiz: string, course: string, assessment: string) =>
    `Estadísticas · ${quiz} · ${course} · ${assessment}`,
  tests: 'Tests',
  firstTry: 'Cuenta solo tu primer intento de cada pregunta.',
  loading: 'Leyendo tus rondas…',
} as const;
