// The texts of DailyPanel.

export const dailyPanelStrings = {
  figure: 'Qué mostrar',
  hint: 'Cada día va de 4:00 a 4:00.',
  today: 'Hoy',
  mean: 'Promedio',
  best: 'Día más alto',
  chart: (name: string) => `${name} por día`,
} as const;
