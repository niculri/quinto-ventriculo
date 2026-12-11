// The texts of RoundDialog.

export const roundDialogStrings = {
  restart: {
    title: '¿Reiniciar la ronda?',
    text: 'Vuelves a la primera pregunta de esta ronda y se borran sus respuestas.',
    yes: 'Reiniciar',
  },
  finish: {
    title: '¿Terminar la ronda?',
    text: (answered: number, total: number) =>
      `Respondiste ${answered} de ${total}. Las que faltan no cuentan, y una ronda terminada no se puede continuar.`,
    yes: 'Terminar',
  },
  cancel: 'Cancelar',
} as const;
