// The texts of courseOptions.

export const courseOptionsStrings = {
  mine: {
    chooseSemester: 'Elige tu semestre',
    addable: (name: string, semester: string) => `${name} · ${semester}`,
  },
} as const;
