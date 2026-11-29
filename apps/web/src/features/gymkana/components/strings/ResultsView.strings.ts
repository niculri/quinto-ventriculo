// The texts of ResultsView.

import { pluralGrouped } from '../../../../shared/lib/plural';

export const resultsViewStrings = {
  loading: 'Leyendo tus rondas…',
  emptyTitle: 'Todavía no haces rondas del Modo CA',
  emptyText:
    'Cuando respondas tus primeras estaciones, aquí verás cuántas llevas buenas, cómo te va por prioridad y por región, las que más fallas y cada ronda que hiciste.',
  goToCa: 'Ir al Modo CA',
  figures: 'Tus resultados en el Modo CA',
  answered: 'Estaciones respondidas',
  partialRounds: (n: number) => `Se cuentan tus últimas ${pluralGrouped(n, 'ronda', 'rondas')}.`,
  partialAnswers: (n: number) =>
    `Por prioridad, por región y en las que más fallas se cuentan tus últimas ${pluralGrouped(n, 'respuesta', 'respuestas')}.`,
  byPriority: 'Por prioridad',
  byRegion: 'Por región',
  practice: (n: number) =>
    n === 1 ? 'Hacer una ronda con esta' : `Hacer una ronda con estas ${n}`,
} as const;
