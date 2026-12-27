// Tests for reading one value of an env file.
import { describe, expect, it } from 'vitest';
import { envFileValue } from '../envFile';

describe('envFileValue', () => {
  it('reads KEY=value with export, quotes and spaces, and null for none or empty', () => {
    const text = 'A=1\nexport B = "two words"\n  C=\'x\'\nD=\n#E=5\n';
    expect(envFileValue(text, 'A')).toBe('1');
    expect(envFileValue(text, 'B')).toBe('two words');
    expect(envFileValue(text, 'C')).toBe('x');
    expect(envFileValue(text, 'D')).toBeNull();
    expect(envFileValue(text, 'E')).toBeNull();
    expect(envFileValue(text, 'F')).toBeNull();
  });
});
