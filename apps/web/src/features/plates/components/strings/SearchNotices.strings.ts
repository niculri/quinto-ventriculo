// The texts of SearchNotices: the correction, as Google writes it, and what else the search went by.

export const searchNoticesStrings = {
  showing: 'Mostrando resultados de',
  asTyped: ', tal como lo escribiste',
  insteadBefore: 'Buscar en cambio',
  meantBefore: '¿Quisiste decir',
  meantAfter: '?',
  acronym: (q: string) => `«${q}» se busca como `,
  synonyms: (q: string) => `Resultados de «${q}» y sus sinónimos: `,
  or: ' o ',
  and: ' y ',
} as const;
