// Copy for the QV-F012 «Costos de AWS» section in Administration → Uso.

export const awsCostsGroupStrings = {
  title: 'Costos de AWS',
  refresh: 'Actualizar costos',
  loading: 'Cargando costos de AWS…',
  monthToDate: (month: string) => `Mes actual (${month})`,
  forecast: 'Proyección fin de mes',
  previousMonth: 'Mes anterior',
  noForecast: 'Sin proyección todavía',
  budgetNote: (budget: string, pct: number) => `${pct} % del tope (${budget})`,
  nearBudget: (budget: string) => `Cerca o sobre el tope mensual (${budget}).`,
  empty: 'Sin cargos registrados en lo que va del mes.',
  columns: {
    service: 'Servicio',
    amount: 'Monto (USD)',
    share: 'Parte',
  },
} as const;
