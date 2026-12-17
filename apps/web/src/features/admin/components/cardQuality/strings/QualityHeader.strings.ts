// The texts of QualityHeader.

export const qualityHeaderStrings = {
  lists: 'Qué lista mostrar',
  figures: {
    measured: 'Tarjetas con cifras',
    few: (min: number) => `Con menos de ${String(min)} estudiantes`,
    suspicious: 'Sospechosas',
    reported: 'Con reportes abiertos',
  },
} as const;
