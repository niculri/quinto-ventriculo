// Loads what draws the formulas (KaTeX, its styles and its fonts), once and only for an article that has them.
import type { MathEngine } from '../model/math';
import { fontsReady } from '../../../shared/lib/useReadingFonts';

const FACES = [
  '400 1em KaTeX_Main',
  '700 1em KaTeX_Main',
  'italic 400 1em KaTeX_Math',
  '400 1em KaTeX_AMS',
  '400 1em KaTeX_Size1',
  '400 1em KaTeX_Size2',
  '400 1em KaTeX_Size3',
  '400 1em KaTeX_Size4',
];

let loading: Promise<MathEngine> | null = null;
let loaded: MathEngine | null = null;

export const loadedMathEngine = () => loaded;

export function loadMathEngine(): Promise<MathEngine> {
  loading ??= Promise.all([import('@qv/math'), import('@qv/math/katex.css')]).then(
    async ([engine]) => {
      await fontsReady(FACES);
      loaded = engine;
      return engine;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}
