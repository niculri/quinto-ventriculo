// The texts of ContentPanels.

export const contentPanelsStrings = {
  students: (n: number) => `${String(n)} ${n === 1 ? 'alumno' : 'alumnos'}`,
  sections: {
    title: 'Secciones más usadas',
    hint: 'Visitas de páginas de los últimos 30 días, por sección del sitio.',
    list: 'Secciones por visitas',
    empty: 'Sin visitas en los últimos 30 días.',
    names: {
      home: 'Inicio',
      career: 'La carrera',
      course: 'Páginas de ramos',
      notes: 'Apuntes',
      anki: 'Anki',
      tests: 'Tests',
      atlas: 'Atlas anatomía',
      search: 'Búsqueda',
      news: 'Novedades',
      settings: 'Opciones',
      other: 'Otras',
    },
  },
  courses: {
    title: 'Ramos más visitados',
    hint: 'Visitas de las páginas de cada ramo (apuntes, Anki, tests) en los últimos 30 días.',
    list: 'Ramos por visitas',
    empty: 'Ningún ramo tuvo visitas en los últimos 30 días.',
  },
  decks: {
    title: 'Mazos con más respuestas',
    hint: 'Respuestas de Anki en los últimos 30 días.',
    list: 'Mazos por respuestas',
    empty: 'Nadie estudió en los últimos 30 días.',
  },
  quizzes: {
    title: 'Tests más usados',
    hint: 'Rondas empezadas en los últimos 30 días.',
    list: 'Tests por rondas',
    empty: 'Nadie empezó un test en los últimos 30 días.',
    finished: (n: number) => `${String(n)} terminadas`,
  },
  notes: {
    title: 'Apuntes más abiertos',
    hint: 'Aperturas de los últimos 30 días.',
    list: 'Apuntes por aperturas',
    empty: 'Sin aperturas contadas en los últimos 30 días.',
  },
  atlas: {
    title: 'Atlas anatomía',
    hint: 'Búsquedas y láminas abiertas.',
    searches: 'Búsquedas',
    plates: 'Láminas abiertas',
    students: 'Alumnos',
    last7: '7 días',
    last30: '30 días',
    none: 'Sin datos del atlas.',
  },
} as const;

export const funnelStrings = {
  title: 'Embudo de entrada',
  hint: 'De la lista de invitados a los que entraron y a los que empezaron a estudiar a tiempo.',
  list: 'Alumnos en cada paso',
  empty: 'Sin datos de acceso.',
  invited: 'Invitados',
  accounts: 'Cuentas creadas',
  signedIn: 'Entraron al sitio',
  activated: 'Se activaron (estudiaron a tiempo)',
  ofFirst: (share: string) => `${share} del primero`,
} as const;
