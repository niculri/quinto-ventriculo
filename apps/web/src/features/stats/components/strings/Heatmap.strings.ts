// The texts of Heatmap.

export const heatmapStrings = {
  title: 'Días de estudio',
  show: 'Ver el mapa',
  hide: 'Ocultar el mapa',
  /** «Racha actual: 4 días · Días estudiados: 40 %». */
  line: ([a, x]: [string, string], [b, y]: [string, string]) => `${a}: ${x} · ${b}: ${y}`,
} as const;
