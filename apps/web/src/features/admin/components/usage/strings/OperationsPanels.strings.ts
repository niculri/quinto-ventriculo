// The texts of OperationsPanels.

export const operationsPanelsStrings = {
  errors: {
    title: 'Errores en el navegador',
    hint: 'Fallas que mandaron las páginas de los alumnos en los últimos 30 días.',
    total: 'Errores',
    groups: 'Tipos distintos',
    list: 'Errores más repetidos',
    empty: 'Ninguna página falló en los últimos 30 días.',
    loading: 'Cargando los errores…',
    failed: 'No se pudieron leer los errores.',
    all: 'Ver todos',
    times: (n: number) => (n === 1 ? '1 vez' : `${String(n)} veces`),
  },
  ingest: {
    title: 'Datos registrados',
    hint: 'Eventos que guarda el sitio por día: visitas, sesiones, búsquedas, láminas y respuestas de Anki.',
    chart: 'Eventos registrados por día',
    events: 'Eventos',
    total: 'Eventos · 30 días',
    answers: 'Respuestas de Anki · 30 días',
    perStudent: 'Eventos por alumno activo · 30 días',
  },
  worker: {
    title: 'Pedidos al Worker',
    chart: 'Pedidos al Worker por día',
    requests: 'Pedidos',
    unavailable: 'No se pudieron leer los pedidos. Intenta de nuevo en un rato.',
    of: (total: string, included: string, share: string) =>
      `${total} de ${included} incluidos al mes (${share})`,
  },
} as const;
