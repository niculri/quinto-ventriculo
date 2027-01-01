// Copy for the C12 «Descargas y actividad inusual» section in Administration → Uso.

export const accessAuditGroupStrings = {
  title: 'Descargas y actividad inusual',
  refresh: 'Actualizar descargas',
  flaggedAlert: (n: number, daily: number, weekly: number) =>
    `${n} ${n === 1 ? 'cuenta superó' : 'cuentas superaron'} el umbral de descarga inusual (${daily}/día o ${weekly}/7 días).`,
  allClear: (daily: number, weekly: number) =>
    `Sin actividad inusual en los últimos 7 días (umbral: ${daily}/día o ${weekly}/7 días).`,
  empty: 'Sin descargas registradas en los últimos 7 días.',
  loading: 'Cargando registro de descargas…',
  badge: 'Inusual',
  columns: {
    email: 'Cuenta',
    today: 'Hoy',
    last7d: '7 días',
    notes: 'Apuntes',
    decks: 'Mazos',
    cards: 'Tarjetas',
    quizzes: 'Tests',
    plates: 'Láminas',
    lastAt: 'Última vez',
  },
} as const;
