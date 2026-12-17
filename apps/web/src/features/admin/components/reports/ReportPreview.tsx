// What a report is about, opened over the reports page: the card as in Anki, or the test's question with its answer.
import { lazy, Suspense } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Eye } from 'lucide-react';
import { CardViewer } from '../../../decks/components/CardViewer';
import { splitCardId } from '../../../reports/model/targets';
import type { ReportGroup } from '../../../reports/api/repository';
import { BlurredBackdrop, CloseX } from '../../../../shared/ui/Dialog';
import { Loading } from '../../../../shared/ui/Loading';
import { button } from '../../../../shared/ui/styles';
import { reportPreviewStrings as s } from './strings/ReportPreview.strings';

const QuestionPreview = lazy(() =>
  import('../../../quiz/components/QuestionPreview').then((m) => ({
    default: m.QuestionPreview,
  })),
);

/** The test, its section and its question of a report of a question; null when the report does not say them. */
function questionOf(group: ReportGroup) {
  const at = group.targetId.indexOf('/');
  const sectionId = group.reports[0]?.location.sectionId;
  if (group.kind !== 'quiz_question' || at < 0 || !sectionId) return null;
  return {
    quizId: group.targetId.slice(0, at),
    questionId: group.targetId.slice(at + 1),
    sectionId,
  };
}

export function canPreview(group: ReportGroup): boolean {
  return group.kind === 'card' || questionOf(group) !== null;
}

export function PreviewButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${button.base} ${button.secondary} px-2.5 py-1 text-sm`}
    >
      <Eye className="size-4" aria-hidden="true" /> {s.open}
    </button>
  );
}

export function ReportPreview({ group, onClose }: { group: ReportGroup; onClose: () => void }) {
  if (group.kind === 'card') {
    const { noteGuid, ord } = splitCardId(group.targetId);
    const card = {
      noteGuid,
      ord,
      deckId: group.reports[0]?.location.deckId ?? '',
      code: group.code,
      version: group.version,
      kind: 'basic' as const,
      text: group.title ?? '',
    };
    return (
      <CardViewer cards={[card]} index={0} onIndexChange={() => undefined} onClose={onClose} />
    );
  }
  const question = questionOf(group);
  if (!question) return null;
  return (
    <Dialog.Root open onOpenChange={onClose}>
      <Dialog.Portal>
        <BlurredBackdrop />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[6vh] left-1/2 z-50 max-h-[88dvh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 overflow-y-auto rounded-2xl border border-border bg-surface p-4 shadow-float sm:p-5"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <Dialog.Title className="min-w-0 font-serif text-lg font-semibold">
              {group.title ?? s.question}
            </Dialog.Title>
            <CloseX />
          </div>
          <Suspense fallback={<Loading text={s.loading} />}>
            <QuestionPreview {...question} />
          </Suspense>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
