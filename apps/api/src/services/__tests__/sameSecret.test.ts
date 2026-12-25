// Two secrets are the same only when all of them is.
import { expect, it } from 'vitest';
import { sameSecret } from '../sameSecret';

it('compares them whole', async () => {
  expect(await sameSecret('clave', 'clave')).toBe(true);
  for (const other of ['', 'clav', 'clave ', 'Clave']) {
    expect(await sameSecret('clave', other)).toBe(false);
  }
});
