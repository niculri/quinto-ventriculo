// The texts of OpenReportsBadge.

export const openReportsBadgeStrings = {
  count: (n: number) => (n > 99 ? '99+' : String(n)),
  open: (n: number) => (n === 1 ? '1 reporte abierto' : `${String(n)} reportes abiertos`),
} as const;
