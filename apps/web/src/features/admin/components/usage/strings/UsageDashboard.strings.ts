// The texts of UsageDashboard.

export const usageDashboardStrings = {
  range: 'Período de los gráficos',
  ranges: [
    { value: 7, label: '7 días', ariaLabel: 'Últimos 7 días' },
    { value: 14, label: '14 días', ariaLabel: 'Últimos 14 días' },
    { value: 30, label: '30 días', ariaLabel: 'Últimos 30 días' },
    { value: 90, label: '90 días', ariaLabel: 'Últimos 90 días' },
    { value: 180, label: '180 días', ariaLabel: 'Últimos 180 días' },
    { value: 365, label: '365 días', ariaLabel: 'Últimos 365 días' },
  ],
  updated: (at: string) => `Actualizado: ${at}`,
  groups: {
    overview: 'Resumen',
    engagement: 'Uso y retención',
    daily: 'Día por día',
    content: 'Lo más usado',
    signals: 'Interacción y fricción',
    operations: 'Operación',
  },
} as const;
