// The texts of StudyNotices.

export const studyNoticesStrings = {
  heavy: {
    title: (cardCount: string, minutes: string) => `Hoy son ${cardCount} tarjetas, ${minutes}`,
    text: 'Puedes parar cuando quieras: lo que no alcances sale mañana.',
    goOn: 'Seguir',
    stop: 'Parar por hoy',
  },
  stopped: {
    title: 'Se detuvo la sesión',
    notSaved: (count: number) =>
      count === 1
        ? 'Quedó 1 respuesta sin guardar: si vuelves a cargar, se pierde.'
        : `Quedaron ${count.toLocaleString('es-CL')} respuestas sin guardar: si vuelves a cargar, se pierden.`,
    retry: 'Reintentar',
    reload: 'Volver a cargar',
  },
} as const;
