// How the site's menu shows: folded as chosen, always folded below 1280px, and its tree opened over the page.
import { useEffect, useState } from 'react';
import { useMediaQuery } from '../../shared/hooks/useMediaQuery';

export function useSideMenu(chosen: boolean, toggle: () => void) {
  const [treeOpen, setTreeOpen] = useState(false);
  // Below 1280px the menu is always its icons, so the page keeps its room; its button opens the tree over the page.
  const cramped = useMediaQuery('(max-width: 1279px)', false);
  const folded = chosen || cramped;
  const showTree = folded && treeOpen;

  useEffect(() => {
    if (!showTree) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTreeOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showTree]);

  return {
    folded,
    showTree,
    setTreeOpen,
    onToggle: cramped ? () => setTreeOpen(true) : toggle,
  };
}
