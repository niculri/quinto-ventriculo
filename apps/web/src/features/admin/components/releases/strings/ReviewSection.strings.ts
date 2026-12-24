// The texts of ReviewSection.

export const reviewSectionStrings = {
  review: {
    title: 'Lista de revisión',
    failed:
      'No se pudieron revisar las imágenes, los textos o el avance de los alumnos. Recarga la página para intentarlo de nuevo.',
    blocks: 'Impiden publicar',
    warns: 'Avisos',
    manual: 'A mano, para este borrador',
    checking: 'Revisando…',
    fine: (n: number, all: number) =>
      n === all ? `Las ${all} reglas están bien.` : `${n} de ${all} reglas están bien.`,
    less: 'Ver menos',
    all: (n: number) => `Ver los ${n}`,
  },
} as const;
