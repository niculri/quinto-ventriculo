// The texts of CareerPage.

export const careerPageStrings = {
  home: 'Inicio',
  title: 'La carrera',
  semesters: 'Semestres',
  years: ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo'],
  nthYear: (year: number) => `${year}.º`,
  year: ' año',
  lead: 'La malla de Medicina con los requisitos de cada ramo.',
  source: (source: string, reviewed: string) => `${source}; revisado el ${reviewed}.`,
} as const;
