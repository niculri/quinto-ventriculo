// The texts of QualityTable.
import { plural } from '../../../../../shared/lib/plural';

export const qualityTableStrings = {
  search: 'Buscar por texto, código o mazo',
  shown: (shown: number, all: number) =>
    `${shown === all ? '' : `${String(shown)} de `}${plural(all, 'tarjeta', 'tarjetas')}`,
  noMatch: 'Ninguna tarjeta de la lista tiene ese texto.',
  open: 'Ver la tarjeta',
  explorer: 'Abrir en el explorador',
  columns: {
    card: 'Tarjeta',
    students: 'Estudiantes',
    first: 'Otra vez, 1.ª vista',
    reviews: 'Otra vez, repasos',
    expected: 'FSRS esperaba',
    time: 'Mediana',
    hidden: 'Ocultas',
  },
  sortBy: (column: string) => `Ordenar por ${column}`,
  hiddenDetail: (suspended: number, buried: number) =>
    `${String(suspended)} suspendida${suspended === 1 ? '' : 's'}, ${String(buried)} enterrada${buried === 1 ? '' : 's'}`,
  version: (v: number) => `v${String(v)}`,
  reports: (n: number) => (n === 1 ? '1 reporte' : `${String(n)} reportes`),
  flagged: (n: number) => `${String(n)} con bandera`,
  leeches: (n: number) => (n === 1 ? '1 sanguijuela' : `${String(n)} sanguijuelas`),
  of: (n: number) => `de ${String(n)}`,
} as const;
