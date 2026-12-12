// The texts of PriorityChoice.

import { pluralGrouped } from '../../../../shared/lib/plural';

export const priorityChoiceStrings = {
  title: 'Prioridades que estudias',
  help: 'Las nuevas salen de las prioridades que elijas; lo que ya viste sigue saliendo a repaso. Siempre queda al menos una.',
  name: (p: number) => `Prioridad ${p}`,
  hint: {
    1: 'Lo esencial: lo que pregunta la prueba.',
    2: 'Lo que completa lo esencial.',
    3: 'Detalle, por si te sobra tiempo.',
  },
  cards: (n: number) => pluralGrouped(n, 'tarjeta', 'tarjetas'),
  /** In the help's place, and no longer than it. */
  seenOff:
    'Ya estudiaste tarjetas de la prioridad 3: sus repasos siguen, pero sus nuevas no salen mientras esté apagada.',
} as const;
