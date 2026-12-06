// The texts of releaseTask.

export const releaseTaskStrings = {
  line: (done: string, total: string, table: string) => `Atlas: ${done} de ${total} ${table}`,
  noRows: 'Atlas: sin filas que mover',
  review: (done: string, total: string) => `Atlas: buscando qué cambió, ${done} de ${total} filas`,
  tables: {
    plate_books: 'libros',
    plates: 'láminas',
    plate_terms: 'términos',
    plate_vocabulary: 'palabras del vocabulario',
    plate_words: 'palabras de los términos',
    plate_spellings: 'formas de escribir',
  } as Record<string, string | undefined>,
} as const;
