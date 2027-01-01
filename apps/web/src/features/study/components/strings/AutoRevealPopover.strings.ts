// Copy for the optional auto-reveal timer popover in StudyTopBar (D9).

export const autoRevealPopoverStrings = {
  buttonLabel: 'Temporizador automático',
  buttonActive: (s: number) => `Temporizador automático: ${s} s`,
  title: 'Mostrar respuesta sola',
  description: 'Al vencer el tiempo se gira la tarjeta; tú sigues eligiendo cómo te fue.',
  off: 'Apagado',
  seconds: (s: number) => `${s} s`,
} as const;
