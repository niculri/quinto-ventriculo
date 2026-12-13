// The texts of NumberField.

const of = (field: string | undefined) => (field ? ` (${field})` : '');

export const numberFieldStrings = {
  less: (step: number, field: string | undefined) => `Restar ${step}${of(field)}`,
  more: (step: number, field: string | undefined) => `Sumar ${step}${of(field)}`,
} as const;
