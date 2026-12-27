// What draws an article's formulas: `ready` at once without formulas, and with them when KaTeX and its fonts are here.
import { useEffect, useState } from 'react';
import { loadMathEngine, loadedMathEngine } from '../api/mathEngine';
import { hasMath } from '../model/math';
import type { MathEngine } from '../model/math';

export function useMathEngine(html: string | undefined): {
  engine: MathEngine | null;
  ready: boolean;
} {
  const needed = html !== undefined && hasMath(html);
  const [engine, setEngine] = useState(loadedMathEngine);
  const [failure, setFailure] = useState<Error | null>(null);
  useEffect(() => {
    if (!needed || engine) return;
    let alive = true;
    loadMathEngine().then(
      (e) => {
        if (alive) setEngine(e);
      },
      (error: unknown) => {
        if (alive) setFailure(error as Error);
      },
    );
    return () => {
      alive = false;
    };
  }, [needed, engine]);
  // As any part of the site that does not load: the route's error, which reloads an old version.
  if (failure) throw failure;
  return { engine: needed ? engine : null, ready: !needed || engine !== null };
}
