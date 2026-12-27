// The body of an article: its HTML sanitized, laid out, with each image opening the viewer, and kept in place while
// only its images are signed again.

import { useImperativeHandle, useRef } from 'react';
import type { KeyboardEvent, MouseEvent, Ref } from 'react';
import type { OpenImage } from '../../../shared/ui/ImageViewer';
import { readingText } from '../../../shared/ui/styles';
import { SafeHtml } from '../../../shared/ui/SafeHtml';
import { useMediaRecovery } from '../../../shared/hooks/useMediaRecovery';
import { useSignedHtml } from '../../../shared/hooks/useSignedHtml';
import { readableText } from '../model/math';
import { sectionAt } from '../model/selection';
import { useMathCopy } from '../hooks/useMathCopy';
import { useMathEngine } from '../hooks/useMathEngine';
import { useScrollableBoxes } from '../hooks/useScrollableBoxes';
import { prepareArticle } from '../model/articleHtml';
import { sanitizeInBrowser } from '../model/sanitize';
import { stepGallery } from '../model/gallery';

interface Props {
  html: string;
  onOpenImage: (image: OpenImage) => void;
  ref?: Ref<HTMLDivElement>;
}

export function NoteContent({ html, onOpenImage, ref }: Props) {
  const { engine } = useMathEngine(html);
  const clean = prepareArticle(sanitizeInBrowser(html), engine);
  const ownRef = useRef<HTMLDivElement>(null);
  const shown = useSignedHtml(clean, ownRef);
  useMediaRecovery(ownRef, shown);
  useScrollableBoxes(ownRef, shown);
  useMathCopy();
  useImperativeHandle(ref, () => ownRef.current!, []);

  const open = (e: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
    if (e.type === 'click' && stepGallery(e.target)) return true;
    const img = (e.target as HTMLElement).closest('figure img');
    if (!(img instanceof HTMLImageElement)) return false;
    const caption = img.closest('figure')?.querySelector('figcaption');
    onOpenImage({
      src: img.currentSrc || img.src,
      alt: img.alt,
      caption: caption ? readableText(caption) : '',
      shown: img.getBoundingClientRect().width,
      ...sectionAt(e.currentTarget, img),
    });
    return true;
  };

  return (
    <SafeHtml
      as="div"
      html={shown}
      ref={ownRef}
      className={readingText}
      onClick={open}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && open(e)) e.preventDefault();
      }}
    />
  );
}
