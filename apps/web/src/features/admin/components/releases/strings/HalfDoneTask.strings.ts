// The texts of HalfDoneTask.

export const halfDoneTaskStrings = {
  kind: { publish: 'una publicación', revert: 'un deshacer' },
  title: (what: string) => `Quedó ${what} a medias`,
  titleDiscarding: (what: string) => `Quedó a medias el descarte de ${what}`,
  head: (id: number, title: string) => `N.º ${id} · ${title}.`,
  started: (when: string, by: string) => `Empezó el ${when}, por ${by}.`,
  hidden:
    'Mientras tanto los alumnos ven el atlas «en actualización» y nada más se puede publicar ni deshacer.',
  proceed: {
    button: 'Continuar',
    busy: 'Continuando…',
    title: (what: string) => `¿Continuar ${what}?`,
    text: {
      publish:
        'Se publica el resto del atlas y, al cerrar, todo lo nuevo a la vez. Sale sin anuncio: si hace falta, se escribe después en Anuncios.',
      revert: 'Se deshace el resto del atlas y, al cerrar, lo publicado vuelve a ser lo de antes.',
    },
  },
  discard: {
    button: 'Descartar',
    busy: 'Descartando…',
    title: (what: string) => `¿Descartar ${what}?`,
    text: {
      publish:
        'Lo que se alcanzó a publicar del atlas vuelve atrás y lo publicado queda como antes de empezar. El borrador no cambia.',
      revert:
        'Lo que se alcanzó a deshacer del atlas vuelve a su lugar y la publicación queda como estaba. Se puede deshacer después.',
    },
  },
  failed: 'No se pudo. Inténtalo de nuevo.',
} as const;
