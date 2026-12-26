// The texts of PieceVersions, its versions and their changes.

export const pieceVersionsStrings = {
  where: (kind: string, place: string | null) => (place ? `${kind} de ${place}` : kind),
  live: (n: number) => `En el sitio está la versión ${n}.`,
  notLive: 'No está en el sitio.',
  search: {
    cards: 'Buscar una tarjeta',
    questions: 'Buscar una pregunta',
    sections: 'Buscar una sección',
  },
  placeholder: 'Su código o parte de su texto',
  onlyFirst: (n: number) => `Son las primeras ${n}: escribe algo más para acotar.`,
  nothing: 'Ninguna lo tiene.',
  entry: { added: 'Entra', changed: 'Cambia', removed: 'Sale' },
  states: {
    live: 'En el sitio',
    waiting: 'Por publicar',
    asks: 'Pregunta algo',
    failed: 'Falló',
  },
  see: 'Ver cambios',
  hide: 'Ocultar cambios',
  before: 'Antes',
  after: 'Después',
  change: { added: 'nueva', changed: 'con cambios', removed: 'sale' },
  nothingChanges: 'Lo que se lee es igual a lo que había en el sitio cuando se subió.',
  notShown:
    'El texto es el mismo: cambia una figura, una tabla, el formato u otro dato que aquí no se ve.',
  more: 'Ver más cambios',
  uploaded: (date: string, by: string) => `Subida el ${date} por ${by}`,
  published: (date: string) => `Publicada el ${date}`,
  withdrawn: (date: string) => `Retirada el ${date}`,
  publish: 'Publicar',
  goBack: 'Volver a esta',
  withdraw: 'Retirar del sitio',
  image: 'Imagen de la tarjeta',
} as const;
