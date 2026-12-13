// The texts of CourseSettingsPage.

export const courseSettingsPageStrings = {
  title: 'Tus ramos',
  intro:
    'Marca como completo un ramo que ya terminaste, o déjalo fuera si no lo vas a estudiar: deja de aparecer en «Hoy» y en tu inicio. Tu avance no se borra, y puedes volver a estudiarlo cuando quieras.',
  studying: 'Estudiando',
  completed: 'Completados',
  out: 'Fuera',
  none: 'No estás estudiando ningún ramo. Elige tu semestre o agrega un ramo en ',
  home: 'tu inicio',
  saveFailed: (error: string) => `No se pudo guardar: ${error}`,
} as const;
