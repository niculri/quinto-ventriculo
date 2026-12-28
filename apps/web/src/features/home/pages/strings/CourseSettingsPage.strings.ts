// The texts of CourseSettingsPage.

export const courseSettingsPageStrings = {
  title: 'Tus ramos',
  intro:
    'Los ramos que estudias aparecen en el menú, en «Hoy» y en tu inicio. Marca como completo uno que ya terminaste, o déjalo fuera si no lo vas a estudiar. Tu avance no se borra, y puedes volver a estudiar un ramo para repasarlo: en la malla sigue como pasado.',
  studying: 'Estudiando',
  completed: 'Completados',
  out: 'Fuera',
  none: 'No estás estudiando ningún ramo. Elige tu semestre o agrega un ramo en ',
  home: 'tu inicio',
  saveFailed: (error: string) => `No se pudo guardar: ${error}`,
} as const;
