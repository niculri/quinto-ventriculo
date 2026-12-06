// The texts of PlateGrid.

export const plateGridStrings = {
  similar: 'Resultados parecidos',
  similarHint: (q: string) =>
    `Láminas que nombran algo cercano a «${q}», aunque no con esas palabras`,
  empty: (q: string) => `Ninguna lámina nombra «${q}».`,
  more: 'Mostrar más',
  loadingMore: 'Cargando…',
} as const;
