// The texts of PublishDialog.

export const publishDialogStrings = {
  title: (n: number) => (n === 1 ? 'Publicar una pieza' : `Publicar ${n} piezas juntas`),
  confirm: 'Publicar',
  busy: 'Publicando…',
  failed: 'No se sabe si alcanzó a publicarse. Mira el historial antes de intentar de nuevo.',
  tell: 'Avisar a los alumnos en Novedades',
  tellHelp: 'Sale media hora después; hasta entonces se puede retirar en «Anuncios».',
  newsTitle: (place: string) => `Nuevo material de ${place}`,
} as const;
