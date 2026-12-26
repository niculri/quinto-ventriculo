// The texts of WaitingPieces and its rows.

export const waitingPiecesStrings = {
  asks: 'Necesita tu respuesta',
  question: '¿Es la misma tarjeta, con otro código?',
  before: 'Publicada',
  after: 'En la versión nueva',
  same: 'Sí, es la misma',
  other: 'No, es otra',
  help: 'Con «Sí», los alumnos conservan su avance en ella.',
  ready: 'Listas para publicar',
  all: (n: number) => (n === 1 ? 'Publicar la que queda' : `Publicar las ${n} listas`),
  chosen: (n: number) => (n === 1 ? 'Publicar la elegida' : `Publicar las ${n} elegidas`),
  publish: 'Publicar',
  choose: (name: string) => `Elegir ${name}`,
  empty: 'No hay nada por publicar.',
  failed: 'No se pudo preparar',
  seeHistory: 'Ver en el historial',
  published: (n: number, title: string) =>
    n === 1 ? `Publicado: ${title}` : `Publicadas ${n} piezas`,
} as const;
