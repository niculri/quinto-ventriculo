// The index of a page with several sections, as an article's: in the right column and, with `bar`, in the bar of a
// narrow screen. It lists the headings with an id inside `content`.
import { useState } from 'react';
import type { RefObject } from 'react';
import { useActiveSection } from '../hooks/useActiveSection';
import { usePageToc } from '../hooks/usePageToc';
import { useTocBar } from '../hooks/useTocBar';
import { activeTitle } from '../lib/toc';
import { Rail } from './Rail';
import { Toc } from './Toc';
import { TocBar } from './TocBar';

export function PageIndex({
  content,
  bar = false,
}: {
  content: RefObject<HTMLElement | null>;
  bar?: boolean;
}) {
  const toc = usePageToc(content);
  const { active, progress } = useActiveSection(content, true);
  const [open, setOpen] = useState(false);
  const tocBar = useTocBar(open, setOpen);
  return (
    <>
      {bar && toc.length ? (
        <TocBar
          of="page"
          bar={tocBar}
          toc={toc}
          active={active}
          progress={progress}
          current={activeTitle(toc, active)}
          open={open}
          setOpen={setOpen}
        />
      ) : null}
      <Rail>
        <Toc of="page" toc={toc} active={active} {...(bar ? { progress } : {})} />
      </Rail>
    </>
  );
}
