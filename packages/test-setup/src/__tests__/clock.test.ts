// Tests that every run starts at the same moment, in the same time zone, and that its clock moves on.
import { expect, it, vi } from 'vitest';
import { moveClock, START } from '../clock';

it('starts at the same noon in every run, in Chile, and moves on', () => {
  const first = Date.now();
  expect(first - START).toBeGreaterThanOrEqual(0);
  expect(new Date().toLocaleDateString('sv-SE')).toBe('2026-12-28');
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('America/Santiago');
  expect(new Date().getTime()).toBeGreaterThanOrEqual(first);
});

it('is still a Date: with arguments, as a class and under the fake clock', () => {
  expect(new Date(0).toISOString()).toBe('1970-01-01T00:00:00.000Z');
  expect(new Date()).toBeInstanceOf(Date);
  vi.useFakeTimers({ now: 5 });
  expect(Date.now()).toBe(5);
  vi.useRealTimers();
  expect(Date.now()).toBeGreaterThanOrEqual(START);
});

it('moves forward when a test asks for it', () => {
  const before = Date.now();
  moveClock(60_000);
  expect(Date.now() - before).toBeGreaterThanOrEqual(60_000);
});

it('can be spied on', () => {
  const spy = vi.spyOn(Date, 'now').mockReturnValue(7);
  expect([Date.now(), new Date().getTime()]).toEqual([7, 7]);
  spy.mockRestore();
  expect(Date.now()).toBeGreaterThanOrEqual(START);
});
