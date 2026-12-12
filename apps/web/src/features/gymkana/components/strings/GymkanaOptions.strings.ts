// The texts of GymkanaOptions.

import type { SwitchKind } from '@qv/study';
import { pluralGrouped } from '../../../../shared/lib/plural';

const UNITS = { topic: 'temas', week: 'semanas', lecture: 'clases' } as const;

export const gymkanaOptionsStrings = {
  title: 'Opciones',
  scope: (assessment: string, kind: SwitchKind) =>
    `Valen para todo ${assessment}, con sus ${UNITS[kind]} y la gymkana: lo que cambies aquí cambia también en `,
  assessmentPage: 'la página del certamen en Anki',
  afterLink: ', donde además se elige la fecha de la prueba.',
  placesHelp:
    'Las nuevas de la gymkana salen de las regiones y fuentes que elijas; lo que ya viste sigue saliendo a repaso. Vale solo para estudiarla como mazo, no para escribir el nombre. Siempre queda al menos una.',
  cards: (n: number, total: number) =>
    n === total
      ? pluralGrouped(total, 'tarjeta', 'tarjetas')
      : `${n.toLocaleString('es-CL')} de ${pluralGrouped(total, 'tarjeta', 'tarjetas')}`,
} as const;
