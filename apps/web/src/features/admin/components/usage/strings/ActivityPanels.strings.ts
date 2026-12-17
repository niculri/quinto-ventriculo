// The texts of ActivityPanels.

export const activityPanelsStrings = {
  active: {
    title: 'Alumnos activos',
    hint: 'Alumnos con al menos una visita, sesión o respuesta: en columnas, los del día; en líneas, los de los 7 y los 30 días hasta él.',
    chart: 'Alumnos activos por día',
    dau: 'DAU',
    wau: 'WAU',
    mau: 'MAU',
  },
  time: {
    title: 'Tiempo de uso',
    hint: 'Minutos de estudio en Anki y de lectura de apuntes, por día.',
    chart: 'Minutos de estudio y de lectura por día',
    study: 'Estudio',
    reading: 'Lectura',
  },
  growth: {
    title: 'Alumnos nuevos por día',
    hint: 'Alumnos que usaron el sitio por primera vez cada día.',
    chart: 'Alumnos nuevos por día',
    newStudents: 'Alumnos nuevos',
  },
  months: {
    title: 'Alumnos activos por mes',
    hint: 'Los últimos 12 meses: alumnos activos en el mes, los nuevos y los que ya venían.',
    chart: 'Alumnos activos y nuevos por mes',
    mau: 'Ya venían',
    newStudents: 'Nuevos',
  },
} as const;
