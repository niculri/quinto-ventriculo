// The texts of BulkActionsBar.

export const bulkActionsBarStrings = {
  region: 'Acciones para reportes seleccionados',
  selected: (n: number) => (n === 1 ? '1 seleccionado' : `${n} seleccionados`),
  markFixed: 'Corregidos',
  markNotError: 'No son error',
  resolveWithNote: 'Resolver con nota…',
  copySelected: 'Copiar seleccionados',
  clear: 'Quitar selección',
  saving: 'Cerrando…',
} as const;
