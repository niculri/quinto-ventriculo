// While an article is open, copying anything with a formula, also with the whole page selected, gives its LaTeX.
import { useEffect } from 'react';
import { mathToCopy } from '../model/mathSelection';

export function useMathCopy() {
  useEffect(() => {
    const copy = (e: ClipboardEvent) => {
      const selection = document.getSelection();
      const copied = selection?.rangeCount ? mathToCopy(selection.getRangeAt(0)) : null;
      if (!copied || !e.clipboardData) return;
      e.clipboardData.setData('text/plain', copied.text);
      e.clipboardData.setData('text/html', copied.html);
      e.preventDefault();
    };
    document.addEventListener('copy', copy);
    return () => document.removeEventListener('copy', copy);
  }, []);
}
