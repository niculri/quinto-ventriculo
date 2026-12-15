// The arrows of the curriculum: the chains before and after a course, what lights up when one is selected, and the knot
// of three courses with the same three requirements.
import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../../../../test/fixtures/curriculum';
import { chainAfter, chainBefore, curriculumGraph, highlightOf, knotLit } from '../graph';

const g = curriculumGraph(CURRICULUM.courses);

describe('the graph', () => {
  it('knows what each course requires and opens, through others too', () => {
    expect(g.opens.get('biologia-celular')).toEqual(['fisiologia', 'farmacologia']);
    expect([...chainBefore(g, 'fisiologia')].sort()).toEqual([
      'anatomia-1',
      'biologia-celular',
      'fisica',
      'quimica',
    ]);
    expect([...chainAfter(g, 'quimica')].sort()).toEqual([
      'biologia-celular',
      'farmacologia',
      'fisiologia',
      'internado-a',
      'internado-b',
      'internado-c',
    ]);
  });

  it('joins the three internships in one knot, and draws straight the rest', () => {
    expect(g.knots).toEqual([
      {
        id: 'knot:internado-a',
        sources: ['farmacologia', 'fisiologia', 'salud-publica'],
        targets: ['internado-a', 'internado-b', 'internado-c'],
      },
    ]);
    expect(g.direct.some(([, to]) => to.startsWith('internado'))).toBe(false);
    expect(g.direct).toContainEqual(['quimica', 'biologia-celular']);
  });

  it('a selected course lights its chains and the arrows between them, and a knot only its lit halves', () => {
    expect(highlightOf(g, null)).toBeNull();
    const h = highlightOf(g, 'farmacologia')!;
    expect([...h.courses].sort()).toEqual([
      'biologia-celular',
      'farmacologia',
      'internado-a',
      'internado-b',
      'internado-c',
      'quimica',
    ]);
    expect(h.arrow('quimica', 'biologia-celular')).toBe(true);
    expect(h.arrow('fisica', 'fisiologia')).toBe(false);
    const lit = knotLit(h, g.knots[0]!);
    expect(lit.from('farmacologia')).toBe(true);
    expect(lit.from('fisiologia')).toBe(false);
    expect(lit.to('internado-b')).toBe(true);
  });
});
