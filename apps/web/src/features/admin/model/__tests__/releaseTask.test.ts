// Tests the batches of a task run to the end, discarded to the end, and the line of its progress bar.
import type { ReleaseTask } from '@qv/schema';
import { describe, expect, it, vi } from 'vitest';
import { atlasTask } from '../../../../test/releases';
import { discardAll, progressLine, progressPercent, runBatches } from '../releaseTask';

const tables = (books: number, plates: number, terms: number): ReleaseTask['tables'] => [
  { table: 'plate_books', total: 2, done: books },
  { table: 'plates', total: 1_900, done: plates },
  { table: 'plate_terms', total: 71_364, done: terms },
];

describe('the batches of a task', () => {
  it('asks for batches until only the finish is left, and shows each one', async () => {
    const step = vi
      .fn<(id: number) => Promise<ReleaseTask>>()
      .mockResolvedValueOnce(atlasTask({ terms: 10, doneTerms: 5 }))
      .mockResolvedValueOnce(atlasTask({ terms: 10, doneTerms: 10 }));
    const shown: number[] = [];
    const last = await runBatches(atlasTask({ terms: 10 }), step, (t) => shown.push(t.done));
    expect(last.stage).toBe('finish');
    expect(step).toHaveBeenCalledTimes(2);
    expect(shown).toEqual([0, 5, 10]);
  });

  it('goes through the review of the atlas before its batches', async () => {
    const step = vi
      .fn<(id: number) => Promise<ReleaseTask>>()
      .mockResolvedValueOnce(atlasTask({ stage: 'review', total: 20, done: 16 }))
      .mockResolvedValueOnce(atlasTask({ terms: 10 }))
      .mockResolvedValueOnce(atlasTask({ terms: 10, doneTerms: 10 }));
    const start = atlasTask({ stage: 'review', total: 20, done: 8 });
    expect((await runBatches(start, step, () => undefined)).stage).toBe('finish');
    expect(step).toHaveBeenCalledTimes(3);
  });

  it('a task without rows asks for no batch', async () => {
    const step = vi.fn<(id: number) => Promise<ReleaseTask>>();
    expect((await runBatches(atlasTask(), step, () => undefined)).stage).toBe('finish');
    expect(step).not.toHaveBeenCalled();
  });

  it('discarding asks at least once, until nothing is left', async () => {
    const discard = vi
      .fn<(id: number) => Promise<ReleaseTask>>()
      .mockResolvedValueOnce(atlasTask({ terms: 10, doneTerms: 4, undoing: true }))
      .mockResolvedValueOnce(atlasTask({ terms: 10, undoing: true }));
    const last = await discardAll(atlasTask({ terms: 10, doneTerms: 8 }), discard, () => undefined);
    expect(last.stage).toBe('discarded');
    expect(discard).toHaveBeenCalledTimes(2);
  });
});

describe('the progress line', () => {
  it('forward: the first table not done, with the numbers as written in Chile', () => {
    const task = atlasTask({ tables: tables(2, 1_900, 34_000), total: 73_266, done: 35_902 });
    expect(progressLine(task)).toBe('Atlas: 34.000 de 71.364 términos');
    expect(progressPercent(task)).toBe(49);
  });

  it('while it looks for what changed: the rows read of all it has to read', () => {
    const task = atlasTask({
      stage: 'review',
      tables: tables(0, 0, 0),
      total: 146_528,
      done: 40_000,
    });
    expect(progressLine(task)).toBe('Atlas: buscando qué cambió, 40.000 de 146.528 filas');
  });

  it('going back: the last table with rows left', () => {
    const task = atlasTask({ tables: tables(2, 700, 0), undoing: true, stage: 'discarding' });
    expect(progressLine(task)).toBe('Atlas: 700 de 1.900 láminas');
  });

  it('all done shows the last table; without rows, says so', () => {
    expect(progressLine(atlasTask({ tables: tables(2, 1_900, 71_364) }))).toBe(
      'Atlas: 71.364 de 71.364 términos',
    );
    expect(progressLine(atlasTask())).toBe('Atlas: sin filas que mover');
    const other = { table: 'plate_new', total: 5, done: 1 };
    expect(progressLine(atlasTask({ tables: [other] }))).toBe('Atlas: 1 de 5 plate_new');
    expect(progressPercent(atlasTask())).toBe(100);
  });
});
