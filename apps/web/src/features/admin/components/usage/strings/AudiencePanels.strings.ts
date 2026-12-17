// The texts of AudiencePanels.

export const audiencePanelsStrings = {
  devices: {
    title: 'Dispositivos',
    hint: 'Visitas de páginas de los últimos 30 días, por dispositivo.',
    chart: 'Visitas por dispositivo',
    center: 'visitas',
    names: { phone: 'Teléfono', tablet: 'Tableta', computer: 'Computador' },
  },
  frequency: {
    title: 'Frecuencia',
    hint: 'Alumnos activos en los últimos 30 días, por cuántos días distintos vinieron.',
    list: 'Alumnos por días que vinieron',
    days: (from: number, to: number) =>
      from === to
        ? from === 1
          ? '1 día'
          : `${String(from)} días`
        : `${String(from)} a ${String(to)} días`,
    students: (n: number) => (n === 1 ? 'alumno' : 'alumnos'),
    empty: 'Nadie vino en los últimos 30 días.',
  },
  hours: {
    title: 'Cuándo usan el sitio',
    hint: 'Visitas de páginas de los últimos 30 días, por día de la semana y hora (Santiago).',
    chart: 'Visitas por día de la semana y hora',
    days: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
    longDays: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'],
    cell: (day: string, hour: number, n: number) =>
      `${day} a las ${String(hour)}:00: ${String(n)} ${n === 1 ? 'visita' : 'visitas'}`,
  },
  retention: {
    title: 'Retención por cohorte',
    hint: 'Alumnos que vinieron por primera vez cada semana, y qué parte volvió 1, 2, … semanas después.',
    chart: 'Retención semanal por cohorte',
    cohort: 'Semana',
    students: 'Alumnos',
    week: (k: number) => `S+${String(k)}`,
    empty: 'Todavía no hay cohortes.',
  },
} as const;
