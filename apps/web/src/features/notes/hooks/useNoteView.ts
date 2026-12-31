// The state of an article's page: the open image, the report and its thanks, the selection, the index (and its
// phone panel), the reading position and place, «Ponte a prueba», the last note, the tip and arriving at a section.
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import type { Note, ReportCategory } from '@qv/schema';
import type { OpenImage } from '../../../shared/ui/ImageViewer';
import { useActiveSection } from '../../../shared/hooks/useActiveSection';
import { useFullscreen } from '../../../shared/ui/useFullscreen';
import { useTitle } from '../../../shared/hooks/useTitle';
import { useTocBar } from '../../../shared/hooks/useTocBar';
import { activeTitle } from '../../../shared/lib/toc';
import type { NoteLocation } from '../../catalog/model/catalog';
import type { ReportLocation, ReportTarget } from '../../reports/api/repository';
import { useTip } from '../../tips/hooks/useTip';
import { rememberNote } from '../api/lastNote';
import { anchorOf } from '../model/anchor';
import { flashHeading } from '../model/flash';
import { PRACTICE_ANCHOR } from '../model/practice';
import { useNoteViewStrings } from './strings/useNoteView.strings';
import { useArticleSelection } from './useArticleSelection';
import { usePractice } from './usePractice';
import { useReadingPlace } from './useReadingPlace';

export interface Reporting {
  target: ReportTarget;
  category?: ReportCategory;
}

export function useNoteView(note: Note, location: NoteLocation | null, remember: boolean) {
  const contentRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<OpenImage | null>(null);
  const [reporting, setReporting] = useState<Reporting | null>(null);
  const [thanks, setThanks] = useState(false);
  useEffect(() => {
    if (!thanks) return;
    const id = setTimeout(() => setThanks(false), 3000);
    return () => clearTimeout(id);
  }, [thanks]);
  const selected = useArticleSelection(bodyRef, !reporting && !image);
  const [tocOpen, setTocOpen] = useState(false);
  const { active, progress } = useActiveSection(contentRef, true);
  const { hash, pathname } = useLocation();
  const targetOf = (place: ReportLocation): ReportTarget => ({
    kind: 'note',
    id: note.id,
    code: note.code ?? null,
    version: note.version ?? null,
    location: { path: pathname, title: note.title, ...place },
  });
  const practice = usePractice(note, location);
  const hasPractice = !!location && !!(practice.quiz ?? practice.deck);
  const toc = hasPractice
    ? [
        ...note.toc,
        { anchor: PRACTICE_ANCHOR, title: useNoteViewStrings.practiceTitle, level: 2 as const },
      ]
    : note.toc;

  useEffect(() => {
    if (remember) rememberNote(note.slug);
  }, [note.slug, remember]);
  const tip = useTip('tip-search', progress >= 0.95);

  useTitle(note.title);

  useEffect(() => {
    if (!hash) return;
    const id = anchorOf(hash);
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    flashHeading(el);
  }, [hash]);
  useReadingPlace(bodyRef);

  const current = activeTitle(toc, active);
  const tocBar = useTocBar(tocOpen, setTocOpen);
  const { fullscreen, toggle: toggleFullscreen } = useFullscreen();
  const onFullscreenKey = useEffectEvent((e: KeyboardEvent) => {
    if (image || reporting || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.key.toLowerCase() !== 'f') return;
    if (
      e.target instanceof HTMLElement &&
      (e.target.isContentEditable || e.target.closest('input, textarea, select'))
    ) {
      return;
    }
    e.preventDefault();
    toggleFullscreen();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onFullscreenKey(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return {
    content: contentRef,
    body: bodyRef,
    image,
    setImage,
    reporting,
    setReporting,
    setThanks,
    thanks,
    selected,
    tocOpen,
    setTocOpen,
    active,
    progress,
    targetOf,
    hasPractice,
    toc,
    tip,
    current,
    tocBar,
    fullscreen,
    toggleFullscreen,
  };
}

export type NoteViewState = ReturnType<typeof useNoteView>;
