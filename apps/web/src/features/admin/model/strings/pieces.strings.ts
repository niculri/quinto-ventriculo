// The texts of what a piece is and how it changes.
import type { PieceEvent, PieceKind } from '@qv/schema/http';
import { pluralGrouped as plural } from '../../../../shared/lib/plural';

type Forms = readonly [one: string, many: string];

/** What the count of a piece's changes counts; the rest only says that it changes. */
const COUNTED: Partial<Record<PieceKind, Forms>> = {
  note: ['sección', 'secciones'],
  deck: ['tarjeta', 'tarjetas'],
  gymkana: ['tarjeta', 'tarjetas'],
  quiz: ['pregunta', 'preguntas'],
};

export const piecesStrings = {
  kind: {
    note: 'Apunte',
    deck: 'Mazo',
    gymkana: 'Gymkana',
    quiz: 'Test',
    course: 'Ramo',
    card_design: 'Tarjetas',
    curriculum: 'Malla',
  } satisfies Record<PieceKind, string>,
  kinds: {
    note: 'Apuntes',
    deck: 'Mazos',
    gymkana: 'Gymkanas',
    quiz: 'Tests',
    course: 'Ramos',
    card_design: 'Diseño de tarjetas',
    curriculum: 'Malla',
  } satisfies Record<PieceKind, string>,
  actions: {
    upload: 'Subida',
    publish: 'Publicada',
    restore: 'Restaurada',
    withdraw: 'Retirada',
  } satisfies Record<PieceEvent['action'], string>,
  counted: (kind: PieceKind, n: number) => {
    const forms = COUNTED[kind];
    return forms ? plural(n, forms[0], forms[1]) : null;
  },
  isNew: (counted: string | null) => (counted ? `Todo es nuevo: ${counted}` : 'Es nuevo'),
  added: (counted: string, n: number) => `${counted} ${n === 1 ? 'nueva' : 'nuevas'}`,
  changed: (n: number) => `${n.toLocaleString('es-CL')} con cambios`,
  removed: (n: number) => `${n.toLocaleString('es-CL')} ${n === 1 ? 'sale' : 'salen'}`,
  whole: 'Cambian sus datos generales',
  wholeOf: {
    note: 'Cambia el título, una figura o el formato',
    deck: 'Cambia el orden de las tarjetas o los datos del mazo',
    gymkana: 'Cambia el orden de las estaciones o los datos de la gymkana',
  },
  same: 'Igual a lo publicado',
  withdrawn: (reason: string) => `Se retiró: ${reason}`,
  withdrawnImages: (n: number) =>
    `Usa ${plural(n, 'imagen que se retiró', 'imágenes que se retiraron')} del sitio: no se puede publicar.`,
  cardsLeave: 'El avance de las que salen se guarda, por si vuelven.',
  answers: (n: number) =>
    n === 1
      ? 'En una cambia el enunciado o la respuesta: lo que se respondió antes en ella deja de contar.'
      : `En ${n} cambia el enunciado o la respuesta: lo que se respondió antes en ellas deja de contar.`,
  shared: 'Para todo el sitio',
  today: 'Hoy',
  rest: { '@article': 'El título, una figura o el formato', '@test': 'Los datos del test' },
  otherRest: 'Los datos generales',
  right: ' (correcta)',
  option: (i: number) => `${String.fromCharCode(97 + i)})`,
} as const;
