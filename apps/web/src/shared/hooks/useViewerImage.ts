// The image of the full-screen viewer: signed again once if its link expired while the page was open, and, if it still
// does not load, a notice with «Reintentar» instead of a black screen.
import { useRef, useState } from 'react';
import { isExpired, mediaPath, secondsNow } from '../lib/signedMedia';
import type { RenewMedia } from '../lib/signedMedia';

type ViewerImageState = 'shown' | 'failed' | 'retrying';

export function useViewerImage(src: string, renew: RenewMedia | null) {
  const [given, setGiven] = useState(src);
  const [current, setCurrent] = useState(src);
  const [state, setState] = useState<ViewerImageState>('shown');
  // A new attempt at the same link needs a new <img>: the browser does not ask again for a `src` that did not change.
  const [attempt, setAttempt] = useState(0);
  const triedRef = useRef(new Set<string>());
  if (given !== src) {
    setGiven(src);
    setCurrent(src);
    setState('shown');
  }

  const recover = async (from: string) => {
    const path = mediaPath(from);
    if (!renew || !path || !isExpired(from, secondsNow()) || triedRef.current.has(from)) {
      setState('failed');
      return;
    }
    triedRef.current.add(from);
    const fresh = await renew(path, secondsNow()).catch(() => null);
    const url = fresh?.(path) ?? null;
    if (!url || url === from || isExpired(url, secondsNow())) setState('failed');
    else setCurrent(url);
  };

  const retry = () => {
    setState('retrying');
    if (isExpired(current, secondsNow())) {
      triedRef.current.delete(current);
      void recover(current);
    } else setAttempt((n) => n + 1);
  };

  return {
    src: current,
    attempt,
    state,
    onError: () => void recover(current),
    onLoad: () => setState('shown'),
    retry,
  };
}
