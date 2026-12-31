// The texts of ReportFiltersBar.
import type { ReportKind } from '@qv/schema';
import type { ReportSort } from '../../../model/reports';

export const reportFiltersBarStrings = {
  kindFilter: 'Filtrar por tipo de contenido',
  all: (n: number) => `Todos (${n})`,
  kindChip: (label: string, n: number) => `${label} (${n})`,
  kinds: {
    card: 'Tarjetas',
    note: 'Apuntes',
    quiz_question: 'Tests',
  } satisfies Record<ReportKind, string>,
  searchLabel: 'Buscar reportes',
  searchPlaceholder: 'Buscar por código, título o comentario…',
  clearSearch: 'Limpiar búsqueda',
  categoryLabel: 'Categoría',
  allCategories: 'Todas las categorías',
  sortLabel: 'Ordenar por',
  sorts: {
    newest: 'Más recientes',
    most_reported: 'Más reportados',
    oldest: 'Más antiguos',
  } satisfies Record<ReportSort, string>,
  compact: 'Vista compacta',
  selectAll: (n: number) => `Seleccionar todos (${n})`,
  clearFilters: 'Limpiar filtros',
  showingFiltered: (shown: number, total: number) => `Mostrando ${shown} de ${total}`,
} as const;
