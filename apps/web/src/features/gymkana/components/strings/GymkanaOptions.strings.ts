// The texts of GymkanaOptions.

import type { SwitchKind } from '@qv/study';

const UNITS = { topic: 'temas', week: 'semanas', lecture: 'clases' } as const;

export const gymkanaOptionsStrings = {
  title: 'Opciones',
  scope: (assessment: string, kind: SwitchKind) =>
    `Valen para todo ${assessment}, con sus ${UNITS[kind]} y la gymkana: lo que cambies aquí cambia también en `,
  assessmentPage: 'la página del certamen en Anki',
  afterLink: ', donde además se elige la fecha de la prueba.',
} as const;
