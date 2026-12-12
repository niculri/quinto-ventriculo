// The texts of NewPerDayField.

export const newPerDayFieldStrings = {
  newPerDay: 'Tarjetas nuevas por día',
  manualHelp: (fallback: number) => `Si no lo cambias, son ${fallback}.`,
  computedHelp: (value: number) =>
    `Lo calcula el sitio con tu fecha. Si la sacas, vuelve a ser ${value}.`,
} as const;
