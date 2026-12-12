// The texts of AssessmentOptions.

import type { SwitchKind } from '@qv/study';

/** Each kind of switch: one of them, and studying one alone. */
const WORDS = {
  topic: ['tema', 'un tema solo'],
  week: ['semana', 'una semana sola'],
  lecture: ['clase', 'una clase sola'],
} as const;

const shared = (deck: string, kind: SwitchKind) =>
  `Es un solo número para todo ${deck}, no uno por ${WORDS[kind][0]}: las nuevas salen de lo que tengas activado, en orden, y si estudias ${WORDS[kind][1]}, también cuentan en ese número.`;

export const assessmentOptionsStrings = {
  assessment: {
    label: (deck: string) => `Opciones de ${deck}`,
    shared,
    examDate: 'Fecha de la prueba',
    examDateHelp: 'Opcional: pon la tuya.',
    suggestion: (date: string) => `Usar el ${date}`,
    removeDate: 'Sacar la fecha',
    finalDays: '¿Cuántos días quieres dejar solo para repasar?',
    finalDaysHelp:
      'Son los últimos días antes de la prueba: ya no salen tarjetas nuevas y repasas lo que viste. Mientras más días dejes, más nuevas por día te tocan hasta entonces. Si cumples lo de cada día, alcanzas a ver todo lo activado.',
  },
} as const;
