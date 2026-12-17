// Whether the site's menu is folded to its icons, remembered in this browser between visits.
import { useState } from 'react';
import { storageKeys } from '../../shared/lib/storage';

function readFolded(): boolean {
  try {
    return localStorage.getItem(storageKeys.menuFolded) === '1';
  } catch {
    return false;
  }
}

export function useMenuFolded(): [boolean, () => void] {
  const [folded, setFolded] = useState(readFolded);
  const toggle = () => {
    const next = !folded;
    setFolded(next);
    try {
      if (next) localStorage.setItem(storageKeys.menuFolded, '1');
      else localStorage.removeItem(storageKeys.menuFolded);
    } catch {
      /* private mode: the menu still folds for this visit */
    }
  };
  return [folded, toggle];
}
