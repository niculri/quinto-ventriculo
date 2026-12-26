// The texts of HistoryList and its filters.

export const historyListStrings = {
  kinds: 'Tipo',
  everything: 'Todo',
  search: 'Buscar una pieza',
  course: 'Ramo',
  allCourses: 'Todos los ramos',
  date: 'Fecha',
  dates: {
    all: 'Cualquier fecha',
    today: 'Hoy',
    week: 'Últimos 7 días',
    month: 'Últimos 30 días',
  },
  none: 'Nada coincide con esos filtros.',
  older: 'Ver más antiguas',
  version: (n: number) => `Versión ${n}`,
  back: (from: number, to: number) => `Versión ${from} → ${to}`,
  reason: (why: string) => `Motivo: ${why}`,
  by: (who: string) => `por ${who}`,
} as const;
