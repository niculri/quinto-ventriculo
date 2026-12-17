// The texts of UsageDashboard.

export const usageDashboardStrings = {
  range: 'Período de los gráficos',
  ranges: { 30: 'Últimos 30 días', 90: 'Últimos 90 días' },
  updated: (at: string) => `Actualizado: ${at}`,
  groups: {
    overview: 'Resumen',
    engagement: 'Uso y retención',
    content: 'Lo más usado',
    operations: 'Operación',
  },
} as const;
