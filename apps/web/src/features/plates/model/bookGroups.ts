// The volumes of a book as one: «Rouvière I», «Rouvière II»… are a single filter, «Rouvière», with their plates added.

export interface BookCount {
  /** The book, or all its volumes that came with the search. */
  ids: string[];
  label: string;
  count: number;
  similar: number;
}

const VOLUME = /\s+(?:[IVX]+|\d+)$/;

/** In the order of each book's first volume. */
export function joinVolumes(
  books: readonly { id: string; label: string; count: number; similar: number }[],
): BookCount[] {
  const groups = new Map<string, BookCount>();
  for (const { id, label: name, count, similar } of books) {
    const label = name.replace(VOLUME, '');
    const group = groups.get(label) ?? { ids: [], label, count: 0, similar: 0 };
    groups.set(label, {
      label,
      ids: [...group.ids, id],
      count: group.count + count,
      similar: group.similar + similar,
    });
  }
  return [...groups.values()];
}
