// What the study screen shows without a card: nothing before the session looks for its first one, then the end
// screen of its mode.
import type { ReactNode } from 'react';
import type { CourseDeckNode } from '../../catalog/model/tree';
import type { CongratsInfo } from '@qv/study';
import { Congrats } from './Congrats';
import { DoneToday } from './DoneToday';
import type { StudyExit } from '../model/exit';

export function StudyEnd({
  info,
  hasSeen,
  full,
  node,
  exit,
  summary,
}: {
  info: CongratsInfo | null;
  hasSeen: (assessmentId: string) => boolean;
  full: boolean;
  node: CourseDeckNode;
  exit: StudyExit;
  summary: ReactNode;
}) {
  return !info ? (
    // Before the session looks for its first card: neither the end screen nor its summary, which would be gone in the
    // next frame.
    <div className="flex-1" />
  ) : full ? (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <Congrats info={info} exit={exit} summary={summary} />
    </div>
  ) : (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <DoneToday info={info} node={node} exit={exit} hasSeen={hasSeen} summary={summary} />
    </div>
  );
}
