// The texts of ReportGroups.

export const reportGroupsStrings = {
  reported: 'Errores reportados',
  showing: 'Qué reportes mostrar',
  open: 'Abiertos',
  resolved: 'Resueltos',
  tab: (label: string, n: number) => `${label} (${n})`,
  names: 'Mostrar quién reportó',
  copyAll: 'Copiar todo para el chat',
  noneOpen: 'No hay reportes abiertos.',
  noneResolved: 'Todavía no hay reportes resueltos.',
  noneMatch: 'Ningún reporte coincide con estos filtros.',
  bulkDone: (resolved: number) =>
    resolved === 1 ? '1 reporte cerrado.' : `${resolved} reportes cerrados.`,
  bulkPartial: (resolved: number, failed: number) =>
    `${resolved} cerrados; ${failed} no se pudieron cerrar.`,
  bulkFailed: 'No se pudieron cerrar los reportes seleccionados.',
  quickDone: (status: string) => `Cerrado: ${status}.`,
  blocked: (n: number) => `Sin permiso para reportar (${n})`,
  noName: 'Cuenta sin nombre',
  blockedPerson: 'Persona bloqueada',
} as const;
