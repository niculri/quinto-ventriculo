// Spanish decimals: «1,5» would be drawn with a space after its comma, as in a list.

/** `1,5` becomes `1{,}5`, except in a chemical formula, whose commas mhchem reads itself. A pair is written `(5, 1)`. */
export function decimalCommas(tex: string): string {
  return tex.replace(/\\(?:ce|pu)\{(?:[^{}]|\{[^{}]*\})*\}|(\d),(?=\d)/g, (all, digit?: string) =>
    digit === undefined ? all : `${digit}{,}`,
  );
}
