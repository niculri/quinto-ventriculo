// Tests that randomness is a series that depends only on its seed, wherever the code takes it from.
import { randomBytes, randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { seedRandom } from '../random';

const draw = () => ({
  number: Math.random(),
  uuid: crypto.randomUUID(),
  node: randomUUID(),
  bytes: randomBytes(4).toString('hex'),
  values: [...crypto.getRandomValues(new Uint32Array(2))],
});

it('gives the same with the same seed, and something else with another', () => {
  seedRandom('one');
  const first = draw();
  expect(draw()).not.toEqual(first);
  seedRandom('one');
  expect(draw()).toEqual(first);
  seedRandom('two');
  expect(draw()).not.toEqual(first);
});

it('gives numbers from 0 to 1 and well-formed identifiers, all different', () => {
  const numbers = Array.from({ length: 1000 }, () => Math.random());
  expect(numbers.every((n) => n >= 0 && n < 1)).toBe(true);
  const ids = Array.from({ length: 1000 }, () => crypto.randomUUID());
  expect(new Set(ids).size).toBe(1000);
  expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

const seen: number[] = [];
it.each([1, 2])('starts each test with its own series (%i)', () => {
  seen.push(Math.random());
  expect(new Set(seen).size).toBe(seen.length);
});
