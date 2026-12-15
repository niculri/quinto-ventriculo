// The arrows under the curriculum: with an area chosen, those of the other areas faded and each half of a knot's line
// with its own course; with a course selected, the knot lit only when its chain goes through it.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CURRICULUM } from '../../../../test/fixtures/curriculum';
import { curriculumGraph, highlightOf } from '../../model/graph';
import { curriculumLayout, traces } from '../../model/layout';
import { CurriculumArrows } from '../CurriculumArrows';

const graph = curriculumGraph(CURRICULUM.courses);
const layout = curriculumLayout(CURRICULUM.courses, CURRICULUM.cycles);
const areaOf = new Map(CURRICULUM.courses.map((c) => [c.id, c.area]));

const shown = (area: string) => {
  const { container } = render(
    <CurriculumArrows
      width={layout.width}
      height={layout.height}
      traces={traces(graph, layout)}
      knots={graph.knots}
      highlight={null}
      faded={(id) => areaOf.get(id) !== area}
    />,
  );
  return [...container.querySelectorAll(':scope > svg > path')].filter(
    (p) => p.getAttribute('opacity') === '1',
  ).length;
};

describe('the arrows with an area chosen', () => {
  it('the internships keep the half of the knot that reaches them; its sources, theirs', () => {
    expect(shown('internships')).toBe(3);
    // Basic sciences: the arrows between two of its courses and the half of the knot that leaves Fisiología.
    const basic = traces(graph, layout).lines.filter((t) =>
      t.knot
        ? areaOf.get(t.knot.side === 'from' ? t.from : t.to) === 'basic-sciences'
        : areaOf.get(t.from) === 'basic-sciences' && areaOf.get(t.to) === 'basic-sciences',
    ).length;
    expect(shown('basic-sciences')).toBe(basic);
  });
});

describe('the knot with a course selected', () => {
  const knot = (selected: string) => {
    const { container } = render(
      <CurriculumArrows
        width={layout.width}
        height={layout.height}
        traces={traces(graph, layout)}
        knots={graph.knots}
        highlight={highlightOf(graph, selected)}
        faded={() => false}
      />,
    );
    const dot = container.querySelector('circle[data-knot]')!;
    return { fill: dot.getAttribute('fill'), opacity: dot.getAttribute('opacity') };
  };

  it('lit when the chain goes through it, faded when it does not', () => {
    expect(knot('fisiologia')).toEqual({ fill: 'var(--brand)', opacity: '1' });
    expect(knot('ingles-1')).toEqual({ fill: 'var(--border-strong)', opacity: '0.15' });
  });
});
