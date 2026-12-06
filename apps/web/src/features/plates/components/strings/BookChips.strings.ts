// The texts of BookChips.

export const bookChipsStrings = {
  books: 'Libros',
  count: (book: string, n: number) => `${book}: ${String(n)} ${n === 1 ? 'lámina' : 'láminas'}`,
  similar: (book: string, n: number) =>
    `${book}: ${String(n)} ${n === 1 ? 'lámina parecida' : 'láminas parecidas'}`,
  similarShort: (n: number) => `${String(n)} ${n === 1 ? 'parecida' : 'parecidas'}`,
} as const;
