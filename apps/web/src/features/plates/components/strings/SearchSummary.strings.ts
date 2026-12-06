// The texts of SearchSummary: how many plates name the search, how many are similar and how many are shown.

export const searchSummaryStrings = {
  exact: (n: number, q: string) =>
    n === 1 ? `1 lámina nombra «${q}»` : `${n.toLocaleString('es-CL')} láminas nombran «${q}»`,
  noExact: (q: string) => `Ninguna lámina nombra «${q}» tal cual`,
  similar: (n: number) => ` · ${n.toLocaleString('es-CL')} ${n === 1 ? 'parecida' : 'parecidas'}`,
  shown: (n: number) => ` · se muestran ${n.toLocaleString('es-CL')}`,
} as const;
