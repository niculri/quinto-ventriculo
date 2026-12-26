// The texts of MoveDialog.
import type { PieceKind } from '@qv/schema/http';

const CARD_PROGRESS =
  'Las tarjetas que siguen conservan su avance. El de las que salen se guarda, por si vuelven.';
const QUIZ_PROGRESS =
  'En las preguntas donde cambie el enunciado o la respuesta, lo que se respondió antes deja de contar.';

export const moveDialogStrings = {
  goBackTitle: (n: number) => `Volver a la versión ${n}`,
  goBackText:
    'Los alumnos la verán como estaba en esa versión. Después se puede volver a la actual.',
  goBackConfirm: 'Volver a esta versión',
  withdrawTitle: 'Retirar del sitio',
  withdrawText:
    'Los alumnos dejan de verla enseguida. Su avance se guarda, y después se puede volver a publicar.',
  withdrawConfirm: 'Retirar',
  publishTitle: (n: number) => `Publicar la versión ${n}`,
  publishText: 'Los alumnos la verán enseguida.',
  reason: 'Por qué',
  reasonIfAny: 'Por qué (si quieres dejarlo anotado)',
  progress: {
    quiz: [QUIZ_PROGRESS],
    deck: [CARD_PROGRESS],
    gymkana: [CARD_PROGRESS],
  } as Partial<Record<PieceKind, string[]>>,
  busy: 'Guardando…',
  failed: 'No se sabe si alcanzó a guardarse. Mira el historial antes de intentar de nuevo.',
  done: (n: number) => `La versión ${n} ya está en el sitio.`,
  withdrawn: 'Ya no está en el sitio.',
} as const;
