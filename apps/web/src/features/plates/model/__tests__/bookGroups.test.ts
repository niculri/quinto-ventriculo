// Tests how the volumes of a book become a single filter.
import { describe, expect, it } from 'vitest';
import { joinVolumes } from '../bookGroups';

const book = (id: string, label: string, count: number, similar = 0) => ({
  id,
  label,
  count,
  similar,
});

describe('the volumes of a book', () => {
  it('with a Roman numeral or a figure, they are one book with their plates added', () => {
    expect(
      joinVolumes([
        book('manual1', 'Manual I', 6, 1),
        book('manual4', 'Manual IV', 1, 2),
        book('tratado1', 'Tratado 1', 14),
        book('tratado2', 'Tratado 2', 12),
      ]),
    ).toEqual([
      { ids: ['manual1', 'manual4'], label: 'Manual', count: 7, similar: 3 },
      { ids: ['tratado1', 'tratado2'], label: 'Tratado', count: 26, similar: 0 },
    ]);
  });

  it('a book in one volume stays as it is, also beside another whose name starts the same', () => {
    expect(joinVolumes([book('atlas', 'Atlas', 3), book('atlash', 'Atlas Histología', 2)])).toEqual(
      [
        { ids: ['atlas'], label: 'Atlas', count: 3, similar: 0 },
        { ids: ['atlash'], label: 'Atlas Histología', count: 2, similar: 0 },
      ],
    );
  });
});
