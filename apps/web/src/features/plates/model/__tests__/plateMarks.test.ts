// The marks a search lights up, with the text of the list and the name written on the image.
import { describe, expect, it } from 'vitest';
import type { PlateResult } from '@qv/schema/plates';
import { foundLabels, litMarks } from '../plateMarks';

const box: [number, number, number, number] = [0.1, 0.1, 0.1, 0.02];

const plate: Pick<PlateResult, 'marks' | 'hits'> = {
  marks: [
    { id: 1, kind: 'label', text: 'Músculo deltoides', box },
    { id: 4, kind: 'label', text: 'Músculo redondo mayor', box, drawn: false },
    { id: 7, kind: 'number', text: '1', box },
    { id: 8, kind: 'legend', text: '1 Nervio axilar', box },
    { id: 9, kind: 'title', text: 'Hombro', box },
  ],
  hits: [
    { text: 'Nervio axilar', place: 'legend', marks: [7, 8] },
    { text: 'Músculo deltoides', place: 'label', marks: [1] },
    { text: 'Músculo redondo mayor', place: 'label', marks: [4] },
    { text: 'Hombro', place: 'title', marks: [9] },
  ],
};

describe('litMarks', () => {
  it('follows the order of the hits; a number says its name, a label not drawn writes its own', () => {
    expect(litMarks(plate).map((m) => [m.id, m.text, m.name])).toEqual([
      [7, '1 · Nervio axilar', 'Nervio axilar'],
      [8, '1 Nervio axilar', null],
      [1, 'Músculo deltoides', null],
      [4, 'Músculo redondo mayor', 'Músculo redondo mayor'],
      [9, 'Hombro', null],
    ]);
  });

  it('a number says what was found, in Spanish when a term also is, capitalized; one without a hit is only its text', () => {
    const marks = [
      { id: 0, kind: 'abbr' as const, text: 'VCS', box },
      { id: 3, kind: 'number' as const, text: '5', box },
      { id: 6, kind: 'number' as const, text: '7', box },
    ];
    const named = litMarks({
      marks,
      hits: [
        { text: 'Vena cava superior', lang: 'la', place: 'abbr', marks: [0] },
        { text: 'vena cava superior', lang: 'es', place: 'abbr', marks: [0] },
        { text: 'Lamina medullaris interna', lang: 'la', place: 'legend', marks: [6] },
      ],
    });
    expect(named.map((m) => [m.text, m.name])).toEqual([
      ['VCS · Vena cava superior', 'Vena cava superior'],
      ['7 · Lamina medullaris interna', 'Lamina medullaris interna'],
      ['5', null],
    ]);
    expect(
      litMarks({
        marks,
        hits: [
          { text: 'Nervus trigeminus', lang: 'la', place: 'legend', marks: [3] },
          { text: 'lámina medular interna', lang: 'es', place: 'legend', marks: [3] },
        ],
      })[0],
    ).toMatchObject({ text: '5 · Lámina medular interna' });
  });

  it('a hit that names a mark the plate does not have lights nothing', () => {
    expect(
      litMarks({ marks: [], hits: [{ text: 'Nervio axilar', place: 'label', marks: [3] }] }),
    ).toEqual([]);
  });
});

describe('foundLabels', () => {
  it('lists each term once, without the title', () => {
    expect(
      foundLabels({
        hits: [...plate.hits, { text: 'Músculo deltoides', place: 'label', marks: [2] }],
      }),
    ).toEqual(['Nervio axilar', 'Músculo deltoides', 'Músculo redondo mayor']);
  });

  it('lists what was found as it is written, without the Latin when some term is not in Latin', () => {
    const hits = [
      { text: 'Lamina medullaris medialis', lang: 'la', place: 'legend' as const, marks: [1] },
      { text: 'lámina medular interna', lang: 'es', place: 'legend' as const, marks: [1] },
      { text: 'Lámina I', place: 'label' as const, marks: [2] },
    ];
    expect(foundLabels({ hits })).toEqual(['lámina medular interna', 'Lámina I']);
    expect(foundLabels({ hits: hits.slice(0, 1) })).toEqual(['Lamina medullaris medialis']);
  });
});
