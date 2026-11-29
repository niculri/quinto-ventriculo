// The texts of QuizStats.

import { pluralGrouped } from '../../../../shared/lib/plural';

export const quizStatsStrings = {
  figures: 'Tus resultados',
  answered: 'Preguntas respondidas',
  noShare: '—',
  fewHint: 'Desde 10 respondidas',
  range: (low: number, high: number) => `entre ${low} y ${high} %`,
  few: (n: number) => pluralGrouped(n, 'respondida', 'respondidas'),
  partialRounds: (n: number) =>
    `En las rondas terminadas y en «Tus rondas» se cuentan tus últimas ${pluralGrouped(n, 'ronda', 'rondas')}.`,
  partialAnswers: (n: number) =>
    `En las que más fallas se cuentan tus últimas ${pluralGrouped(n, 'respuesta', 'respuestas')}.`,
  seen: (seen: number, total: number) =>
    `Preguntas vistas: ${seen.toLocaleString('es-CL')} de ${total.toLocaleString('es-CL')}`,
  missing: (n: number) => ` · te ${n === 1 ? 'falta' : 'faltan'} ${n.toLocaleString('es-CL')}`,
  allSeen: ' · ya las respondiste todas',
  practiceUnseen: (n: number) =>
    n === 1 ? 'Practicar la que no has visto' : `Practicar las ${n} que no has visto`,
  byGroup: 'Por grupo',
  byUnit: 'Por semana',
  practiceHardest: (n: number) => (n === 1 ? 'Practicar esta' : `Practicar estas ${n}`),
  question: (group: string, n: number) => `${group}, pregunta ${n}`,
  origins: {
    cover: 'Ronda nueva',
    restart: 'Reiniciada',
    repeat_all: 'Repetir todo',
    repeat_wrong: 'Repetir las malas',
  },
  questions: (n: number) => pluralGrouped(n, 'pregunta', 'preguntas'),
  emptyTitle: (tabs: boolean) =>
    tabs ? 'Todavía no haces rondas en esta pestaña' : 'Todavía no haces rondas de este test',
  emptyText: (weeks: boolean) =>
    `Cuando respondas tus primeras preguntas, aquí verás cuántas llevas buenas (solo tu primer intento de cada una), cómo te va por grupo${weeks ? ' y por semana' : ''}, las que más fallas y cada ronda que hiciste.`,
  goToTest: 'Ir al test',
} as const;
