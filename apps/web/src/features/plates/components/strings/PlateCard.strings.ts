// The texts of PlateCard, also those of the viewer: a plate's reference and its book.

export const plateCardStrings = {
  plate: (code: string) => `lám. ${code}`,
  page: (page: number) => `pág. ${String(page)}`,
  source: (book: string, ref: string) => (ref ? `${book} · ${ref}` : book),
  more: (n: number) => `+${String(n)}`,
  open: (title: string) => `Abrir la lámina «${title}»`,
  untitled: 'Lámina sin título',
} as const;
