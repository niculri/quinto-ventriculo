// What a formula may use: KaTeX's commands, the chemical ones, the units and the colors that follow the site's theme.
import type { KatexOptions } from 'katex';

const MATH_COLORS = {
  rojo: 'math-red',
  azul: 'math-blue',
  verde: 'math-green',
  naranjo: 'math-orange',
  morado: 'math-purple',
} as const;

/** Fixed colors, which one of the two themes would hide. */
const FIXED_COLORS = ['\\color', '\\textcolor', '\\colorbox', '\\fcolorbox'];

const COLOR_CLASSES = new Set<string>(Object.values(MATH_COLORS));

/** Anything KaTeX would only warn about, or draw in red, is an error. */
export function katexOptions(options: KatexOptions = {}): KatexOptions {
  return {
    ...options,
    throwOnError: true,
    strict: (code: string) => (code === 'htmlExtension' ? 'ignore' : 'error'),
    trust: (context) => {
      if (context.command === '\\htmlClass' && COLOR_CLASSES.has(context.class)) return true;
      throw new Error(`${context.command} no se permite en una fórmula`);
    },
    // A new object each time: KaTeX writes in it what a formula defines.
    macros: {
      '\\un': '\\,\\mathrm{#1}',
      ...Object.fromEntries(
        FIXED_COLORS.map((name) => [
          name,
          () => {
            throw new Error(
              `${name} no se permite en una fórmula: usa \\rojo, \\azul, \\verde, \\naranjo o \\morado`,
            );
          },
        ]),
      ),
      ...Object.fromEntries(
        Object.entries(MATH_COLORS).map(([name, css]) => [`\\${name}`, `\\htmlClass{${css}}{#1}`]),
      ),
    },
  };
}
