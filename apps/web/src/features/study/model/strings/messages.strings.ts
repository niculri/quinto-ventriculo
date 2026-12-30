// The texts of messages.

export const messagesStrings = {
  session: {
    leech: 'Fallaste esta tarjeta muchas veces: quedó marcada como difícil.',
    leechSuspended:
      'Fallaste esta tarjeta muchas veces y quedó suspendida. Puedes quitarle la suspensión en el explorador.',
    hidden: {
      bury_card: 'Tarjeta enterrada.',
      bury_note: 'Nota enterrada.',
      suspend_card: 'Tarjeta suspendida.',
      suspend_note: 'La nota se ha suspendido.',
    },
    skipped: 'Saltada por hoy.',
    neverAgain: 'Esta tarjeta no se mostrará más.',
    undone: (action: string) => `Deshecho: ${action}`,
    nothingToUndo: 'No hay nada que deshacer',
    redone: (action: string) => `Rehecho: ${action}`,
    nothingToRedo: 'No hay nada que rehacer',
    undoRefused:
      'No se deshizo: después estudiaste en otra pestaña o dispositivo, y lo que hiciste quedó guardado.',
    cardNotSaved:
      'Una respuesta no se guardó: esa tarjeta cambió en otra pestaña o dispositivo. Las demás siguen guardándose.',
    changedElsewhere:
      'Esta tarjeta cambió en otra pestaña o dispositivo. Vuelve a cargar para seguir estudiando.',
    notSaved: 'No se pudo guardar tu avance. Revisa tu conexión e inténtalo de nuevo.',
  },
} as const;
