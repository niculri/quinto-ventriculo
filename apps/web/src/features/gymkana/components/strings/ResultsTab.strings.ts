// The texts of ResultsTab.

export const resultsTabStrings = {
  loading: 'Leyendo tus rondas…',
  emptyTitle: 'Todavía no haces rondas del Modo CA',
  emptyText:
    'Cuando respondas tus primeras estaciones, aquí verás cuántas llevas buenas, cómo te va por prioridad y por región, las que más fallas y cada ronda que hiciste.',
  goToCa: 'Ir al Modo CA',
  anki: 'Modo Anki',
  seen: (seen: number, total: number) =>
    `Ya viste ${seen.toLocaleString('es-CL')} de ${total.toLocaleString('es-CL')} estaciones como tarjetas.`,
  stats: 'Estadísticas de tus tarjetas',
} as const;
