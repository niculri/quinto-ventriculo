// Texts of CurriculumHeaders.
export const curriculumHeadersStrings = {
  cycle: (name: string, degree: string, credits: string) => `${name} · ${degree} · ${credits}`,
  passed: '✓ Pasado',
  studying: 'Cursando',
  passedYear: '✓ Pasé el año',
  passedLabel: (what: string) => `Marcar todo el ${what} como pasado`,
  studyingLabel: (what: string) => `Marcar todo el ${what} como cursando`,
} as const;
