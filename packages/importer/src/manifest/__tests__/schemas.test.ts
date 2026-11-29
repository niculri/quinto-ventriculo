// Tests the schemas of the content folder: the catalog and a test's manifest entry.
import { Assessment } from '@qv/schema';
import { describe, expect, it } from 'vitest';
import { QuizzesManifest } from '../schemas';

describe('the catalog', () => {
  const assessment = {
    id: 'anatomia-1/certamen-1',
    courseId: 'anatomia-1',
    name: 'C1',
    position: 1,
  };

  it('a date the author suggests is optional, and has to be a date', () => {
    expect(Assessment.parse(assessment).suggestedDate).toBeUndefined();
    expect(Assessment.parse({ ...assessment, suggestedDate: '2026-11-05' }).suggestedDate).toBe(
      '2026-11-05',
    );
    expect(() => Assessment.parse({ ...assessment, suggestedDate: '5 de noviembre' })).toThrow();
    expect(() => Assessment.parse({ ...assessment, suggestedDate: '2026-02-31' })).toThrow();
  });
});

describe('a test’s manifest entry', () => {
  const entry = { slug: 'practica', position: 1, folder: 'Test - Práctica' };
  const parse = (extra: Record<string, unknown>) =>
    QuizzesManifest.safeParse({ assessmentId: 'a/c', tests: [{ ...entry, ...extra }] });

  it('a question takes an explanation, a unit or both, never neither', () => {
    expect(parse({ questions: { q1: { unit: 's09' }, q2: { explanation: 'x' } } }).success).toBe(
      true,
    );
    const empty = parse({ questions: { q1: {} } });
    expect(empty.success).toBe(false);
    expect(JSON.stringify(empty.error?.issues)).toContain('necesita «explanation» o «unit»');
  });

  it('the units have an id like a slug and a title; «changes» is true or false', () => {
    expect(parse({ units: [{ id: 's09', title: 'S09' }], changes: true }).success).toBe(true);
    expect(parse({ units: [{ id: 'S 09', title: 'S09' }] }).success).toBe(false);
    expect(parse({ units: [] }).success).toBe(false);
    expect(parse({ changes: 'sí' }).success).toBe(false);
  });
});
