// The texts of BulkResolveDialog.

export const bulkResolveDialogStrings = {
  title: (n: number) =>
    n === 1 ? 'Resolver 1 grupo seleccionado' : `Resolver ${n} grupos seleccionados`,
  summary: (groups: number, reports: number) =>
    `Cierra ${reports === 1 ? '1 reporte' : `${reports} reportes`} en ${groups === 1 ? '1 contenido' : `${groups} contenidos`}. Cada persona verá la decisión y la nota en «Mis reportes».`,
  submit: (n: number) => (n === 1 ? 'Resolver el reporte' : `Resolver los ${n}`),
} as const;
