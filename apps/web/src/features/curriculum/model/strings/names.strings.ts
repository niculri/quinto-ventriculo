// Texts of names.ts.
import type { CurriculumArea } from '@qv/schema/curriculum';

export const namesStrings = {
  areas: {
    'basic-sciences': 'Ciencias básicas',
    'public-health': 'Salud pública e investigación',
    humanities: 'Profesión, ética y humanidades',
    clinical: 'Clínica',
    internships: 'Internados',
    other: 'Inglés y electivos',
  } satisfies Record<CurriculumArea, string>,
  years: ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo'],
  year: (word: string) => `${word} año`,
  nthYear: (n: number) => `Año ${String(n)}`,
  semester: (n: number) => `${String(n)}.${n === 1 || n === 3 ? 'er' : 'º'} semestre`,
  credits: (n: number) => (n === 1 ? '1 crédito' : `${String(n)} créditos`),
  courses: (n: number) => (n === 1 ? '1 ramo' : `${String(n)} ramos`),
} as const;
