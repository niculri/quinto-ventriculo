// The texts of PriorityHelp.

export const priorityHelpStrings = {
  question: '¿Qué es la prioridad?',
  name: (p: number) => `Prioridad ${p}`,
  meaning: {
    1: 'Lo que pide la guía del TP o preguntan los controles de otros años, hasta unas dos vistas de cada estructura, y las fotos de los preparados del curso.',
    2: 'Otras vistas de lo mismo y lo que nombra la clase.',
    3: 'Lo que viene solo del libro y las fotos casi iguales a otras.',
  },
  order:
    'La 1 es lo esencial: si tienes poco tiempo, parte por ella. En el Modo CA eliges qué prioridades entran a cada ronda.',
} as const;
