// The texts of UsagePage.

export const usagePageStrings = {
  title: 'Uso',
  analytics: 'Visitas y páginas en Cloudflare',
  intro:
    'Cifras exactas, desde 0, que suman a los alumnos sin decir quiénes. Los días son de Santiago y empiezan a las 4:00, como en Anki. Se calculan cada 10 minutos; «Recalcular» las trae al momento.',
  refresh: 'Recalcular',
  refreshFailed: 'No se pudieron recalcular las cifras. Intenta de nuevo en un rato.',
  errorsBefore: 'Las páginas que fallaron en el navegador están en ',
  errors: 'Errores',
  noActivity:
    'Todavía no se pudo leer la actividad de los alumnos (DAU, retención, secciones): se muestra el resumen de siempre.',
} as const;
