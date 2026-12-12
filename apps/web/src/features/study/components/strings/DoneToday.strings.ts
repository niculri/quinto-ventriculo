// The texts of DoneToday.

export const doneTodayStrings = {
  done: {
    inactiveTitle: 'Todavía no activas esta materia',
    inactiveText:
      'Todo parte desactivado. Activa lo que estás viendo en clases (un tema, una semana o una clase) y empezarán a salir sus tarjetas nuevas.',
    choose: 'Elegir qué estudiar',
    title: 'Listo por hoy',
    review: (label: string | null) =>
      label !== null ? `Repasar ${label}, sin cambiar fechas` : 'Repasar igual, sin cambiar fechas',
    roseTo: (n: number) => `Para llegar a la fecha, ahora son ${n} al día.`,
    finalReviewDays: 'Estás en los días de repaso final: no salen tarjetas nuevas.',
    lastNewDay:
      'Ya viste tus tarjetas nuevas de hoy. Mañana empieza el repaso final: no salen más.',
    moreTomorrow: 'Ya viste tus tarjetas nuevas de hoy. Mañana salen más.',
    moreTomorrowOr: 'Ya viste tus tarjetas nuevas de hoy. Mañana salen más',
    raiseIn: ', o puedes subir el número en',
    buried: 'Las tarjetas que saltaste vuelven mañana.',
    inactiveNew: 'Hay más materia sin activar.',
    unchosenNew: (n: number) =>
      `${n === 1 ? 'Queda 1 tarjeta nueva' : `Quedan ${n.toLocaleString('es-CL')} tarjetas nuevas`} de prioridades que no elegiste`,
    addIn: (n: number) => (n === 1 ? '. Puedes sumarla en' : '. Puedes sumarlas en'),
    tomorrow: (n: number) => `Mañana: ${n} ${n === 1 ? 'tarjeta' : 'tarjetas'} de repaso.`,
  },
} as const;
