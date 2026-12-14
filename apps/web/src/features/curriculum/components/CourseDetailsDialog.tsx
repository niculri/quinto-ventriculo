// Below the wide screens, the details of a course open over the page from the «i» of its card.
import * as Dialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';
import { DimBackdrop, GhostCloseX } from '../../../shared/ui/Dialog';
import { courseDetailsDialogStrings as s } from './strings/CourseDetailsDialog.strings';

export function CourseDetailsDialog({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <DimBackdrop />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[85dvh] w-[min(94vw,26rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-border bg-surface p-5 shadow-soft">
          <div className="-mt-1 -mr-2 flex items-center justify-between">
            <Dialog.Title className="text-xs font-semibold tracking-wide text-muted uppercase">
              {s.detailsTitle}
            </Dialog.Title>
            <GhostCloseX />
          </div>
          <Dialog.Description className="sr-only">{s.railHint}</Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
