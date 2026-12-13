// The texts of AssessmentOptions.

import type { SwitchKind } from '@qv/study';

/** Each kind of switch: one of them, and studying one alone. */
const WORDS = {
  topic: ['tema', 'un tema solo'],
  week: ['semana', 'una semana sola'],
  lecture: ['clase', 'una clase sola'],
} as const;

const shared = (deck: string, kind: SwitchKind) =>
  `Vale para todo ${deck}, no por ${WORDS[kind][0]}: las nuevas salen en orden de lo que tengas activado, y las de ${WORDS[kind][1]} también cuentan.`;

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
      'Los últimos días antes de la prueba no salen nuevas: solo repasas. Más días de repaso, más nuevas por día hasta entonces; si cumples cada día, ves todo lo activado.',
  },
} as const;
