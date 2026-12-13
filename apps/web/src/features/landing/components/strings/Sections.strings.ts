// The texts of Sections.

export const sectionsStrings = {
  inside: {
    title: 'Qué hay adentro',
    lead: 'Lo que ya puedes usar con tu cuenta.',
    notes: {
      title: 'Apuntes tipo wiki, con buscador',
      text: 'Cada clase y seminario como una página para leer, con sus figuras, lo que enfatizó el profe y los errores de las diapositivas corregidos. El buscador te lleva directo a la sección, sin importar acentos ni mayúsculas.',
    },
    cards: {
      title: 'Tarjetas que te dicen cuándo repasar',
      text: 'Tarjetas con FSRS, el método que usa Anki para calcular cuándo repasar cada una antes de que la olvides. Activas las semanas o clases que te tocan, eliges cuántas nuevas ver al día y pones la fecha de tu prueba: el sitio arma el plan para que llegues con todo visto. El temporizador es opcional, y el «Modo avanzado» trae el Anki completo para quien lo quiere.',
    },
    tests: {
      title: 'Tests de práctica',
      text: 'Preguntas de alternativas de certámenes de años anteriores y preguntas nuevas, con el veredicto al instante, la explicación de cada alternativa y la opción de repetir solo las que fallaste.',
    },
    gymkana: {
      title: 'Gymkana de anatomía',
      text: 'Fotos de preparados con un alfiler en la estructura, para llegar al práctico reconociéndolas. En el Modo Anki las repasas como tarjetas; en el Modo CA escribes el nombre, como en el certamen, y ves tus resultados de cada ronda.',
    },
    stats: {
      title: 'Tu avance, a la vista',
      text: 'Tus días de estudio y tu racha, cuánto respondes y aciertas, y las tarjetas que más te cuestan, por ramo y por certamen, para saber qué reforzar.',
    },
    career: {
      title: 'Ordenado, al día y corregido entre todos',
      text: 'Todo va por semestre, ramo y certamen, en el computador o el teléfono. En Novedades ves lo que se publica, y con «Reportar error» avisas un error en una tarjeta, un apunte o una pregunta; en «Mis reportes» ves qué pasó con cada uno.',
    },
  },
  coming: {
    title: 'Lo que viene',
    lead: 'En preparación. Cuando esté listo, aparecerá en tu misma cuenta, sin hacer nada más.',
    courses: {
      title: 'Más ramos y certámenes',
      text: 'El material se va sumando ramo por ramo, empezando por los del primer año, con sus apuntes, tarjetas y tests.',
    },
    summaries: {
      title: 'Resúmenes de certamen',
      text: 'Todo lo que entra en un certamen en una sola lectura corrida, para el repaso final.',
    },
    seminars: {
      title: 'Seminarios resueltos',
      text: 'Las resoluciones de los seminarios y los solucionarios de las guías de ejercicios, explicados paso a paso.',
    },
  },
  soon: 'Pronto',
  howTo: {
    title: 'Cómo se usa',
    text: (search: string) =>
      `Entras con tu cuenta @ug.uchile.cl, sin contraseñas nuevas que recordar. En el inicio eliges semestre y ramo, y dentro de cada certamen están sus clases y seminarios. Buscas con ${search} desde cualquier página, y en los ramos con tarjetas, «Estudiar» te muestra las que tocan hoy; tu avance se guarda solo.`,
  },
} as const;
