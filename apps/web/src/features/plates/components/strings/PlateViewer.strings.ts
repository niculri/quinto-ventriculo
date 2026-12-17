// The texts of PlateViewer.

export const plateViewerStrings = {
  close: 'Cerrar',
  previous: 'Rótulo anterior',
  next: 'Rótulo siguiente',
  position: (i: number, n: number) => `${String(i)} de ${String(n)}`,
  none: 'sin rótulos',
  labels: 'Rótulos hallados',
  zoom: 'Acercar la lámina',
  help: 'Rueda, doble clic o + − para acercar · arrastra para moverte · ← → de un rótulo a otro · D muestra u oculta el destacado · N, los nombres agregados · Esc para cerrar',
} as const;
