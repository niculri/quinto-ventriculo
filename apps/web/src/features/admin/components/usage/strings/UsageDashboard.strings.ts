// The texts of UsageDashboard.

export const usageDashboardStrings = {
  range: 'Período de los gráficos',
  ranges: [
    { value: 30, label: 'Últimos 30 días' },
    { value: 90, label: 'Últimos 90 días' },
  ],
  updated: (at: string) => `Actualizado: ${at}`,
  groups: {
    overview: 'Resumen',
    engagement: 'Uso y retención',
    daily: 'Día por día',
    content: 'Lo más usado',
    operations: 'Operación',
  },
} as const;
