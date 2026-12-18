// Tests the hours of the study day's end and the name of the student's time zone.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAY_END_HOURS, zoneName } from '../dayEnd';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DAY_END_HOURS', () => {
  it('are the 24 hours of the day, from 0 to 23', () => {
    expect(DAY_END_HOURS).toHaveLength(24);
    expect(DAY_END_HOURS[0]).toBe('0');
    expect(DAY_END_HOURS[23]).toBe('23');
  });
});

describe('zoneName', () => {
  it('is the name the browser gives the zone', () => {
    expect(zoneName('America/Santiago')).toMatch(/Chile/);
  });

  it('is the zone itself when the browser does not know it', () => {
    expect(zoneName('Nada/Inventada')).toBe('Nada/Inventada');
  });

  it('is the zone itself when the browser gives its date no name for the zone', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts').mockReturnValue([
      { type: 'literal', value: ' ' },
    ]);
    expect(zoneName('America/Santiago')).toBe('America/Santiago');
  });
});
