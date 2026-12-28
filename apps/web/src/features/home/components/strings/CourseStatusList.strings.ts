// The texts of CourseStatusList.

export const courseStatusListStrings = {
  status: (name: string) => `Qué haces con ${name}`,
  studying: 'Estudiando',
  completed: 'Completo',
  out: 'Fuera',
  review: 'Repasando',
  moved: 'Cambiado',
} as const;
