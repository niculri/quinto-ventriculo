// How «Servidores» writes its figures and cuts its period.
import { describe, expect, it } from 'vitest';
import { serversReport } from '../../../../test/fixtures/serversReport';
import {
  bytes,
  chartOf,
  count,
  failedShare,
  lastOf,
  maxOf,
  meanOf,
  milliseconds,
  minOf,
  percent,
  sumOf,
} from '../servers';

describe('the figures', () => {
  it('each with its unit, and a dash without one', () => {
    expect([percent(6.25), count(1234.4), milliseconds(18), milliseconds(2300)]).toEqual([
      '6,3 %',
      '1.234',
      '18 ms',
      '2,3 s',
    ]);
    expect([bytes(1500), bytes(580.1e6), bytes(15.2e9)]).toEqual(['1,5 kB', '580,1 MB', '15,2 GB']);
    expect([percent(null), bytes(null)]).toEqual(['—', '—']);
  });

  it('of a line, without its gaps; null with none', () => {
    const line = [null, 2, 6, null];
    expect([lastOf, maxOf, minOf, sumOf, meanOf].map((f) => f(line))).toEqual([6, 6, 2, 8, 4]);
    for (const f of [lastOf, maxOf, minOf, sumOf, meanOf]) expect(f([null])).toBeNull();
  });

  it('the share that failed weighs each step by its requests', () => {
    const site = { requests: [90, 10, null], bytes: [], errorRate: [0, 50, null] };
    expect(failedShare(site)).toBe(5);
    expect(failedShare({ requests: [null], bytes: [], errorRate: [null] })).toBeNull();
  });
});

describe('chartOf', () => {
  it('starts where the first of its lines has a figure', () => {
    const report = serversReport({
      steps: ['2026-12-27T18:00:00.000Z', '2026-12-27T18:30:00.000Z', '2026-12-27T19:00:00.000Z'],
    });
    const chart = chartOf(report, [
      [null, null, 1],
      [null, 2, 3],
      [null, null, null],
    ])!;
    expect(chart.axisLabels).toEqual(['15:30', '16:00']);
    expect(chart.labels[0]).toMatch(/27 de diciembre, 15:30$/);
    expect(chart.cut([null, 2, 3])).toEqual([2, 3]);
    expect(chartOf(report, [[null, null, null]])).toBeNull();
  });

  it('a week and a month write the day', () => {
    const steps = ['2026-12-27T07:00:00.000Z'];
    const week = chartOf(serversReport({ range: 'week', steps }), [[1]])!;
    expect(week.axisLabels[0]).toMatch(/^27.dic/);
    const month = chartOf(serversReport({ range: 'month', steps }), [[1]])!;
    expect(month.labels[0]).toMatch(/27 de diciembre$/);
  });
});
