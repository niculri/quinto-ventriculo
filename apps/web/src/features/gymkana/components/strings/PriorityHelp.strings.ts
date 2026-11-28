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
    'En el Modo Anki, las estaciones nuevas salen en ese orden: primero las de prioridad 1, después las de 2 y al final las de 3. En el Modo CA eliges cuáles entran a la ronda.',
} as const;
