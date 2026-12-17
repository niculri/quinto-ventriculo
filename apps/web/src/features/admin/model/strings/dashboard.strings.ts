// The texts of the usage dashboard's figures.

export const dashboardStrings = {
  kpi: {
    dau: 'Activos hoy (DAU)',
    wau: 'Activos en 7 días (WAU)',
    mau: 'Activos en 30 días (MAU)',
    stickiness: 'Adherencia (DAU/MAU)',
    newStudents: 'Alumnos nuevos · 30 días',
    study: 'Minutos de estudio · 30 días',
    reading: 'Minutos de lectura · 30 días',
    errors: 'Errores · 30 días',
  },
  against: {
    lastWeek: 'vs. el mismo día hace 7 días',
    weekBefore: 'vs. la semana anterior',
    monthBefore: 'vs. los 30 días anteriores',
    none: 'sin período anterior',
  },
  percent: (n: number) =>
    `${new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 }).format(n)} %`,
} as const;
