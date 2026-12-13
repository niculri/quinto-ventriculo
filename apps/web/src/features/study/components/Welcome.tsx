// The simple mode's welcome: how studying works here, shown until it is closed once.
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { button } from '../../../shared/ui/styles';
import type { StudyPreferences } from '../../progress/api/repository';
import { useSavePreferences } from '../../progress/queries';
import { BlurredBackdrop } from '../../../shared/ui/Dialog';
import { welcomeStrings } from './strings/Welcome.strings';

export function Welcome({ prefs }: { prefs: StudyPreferences }) {
  const [open, setOpen] = useState(true);
  const save = useSavePreferences();
  const close = () => {
    setOpen(false);
    save.mutate({ from: prefs, to: { ...prefs, welcomeSeen: true } });
  };
  return (
    // Without a trigger, Radix only calls it to close.
    <Dialog.Root open={open} onOpenChange={close}>
      <Dialog.Portal>
        <BlurredBackdrop />
        <Dialog.Content
          className="fixed top-4 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 flex-col rounded-2xl border border-border bg-surface p-5 shadow-float sm:top-[16vh]"
          // Focus does not go to a button behind: space and Enter have to show the answer.
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <Dialog.Title className="font-serif text-xl font-semibold">
            {welcomeStrings.welcome.title}
          </Dialog.Title>
          <Dialog.Description className="mt-3 text-sm text-muted">
            {welcomeStrings.welcome.text}
          </Dialog.Description>
          <div className="mt-5 flex justify-end">
            <button type="button" onClick={close} className={`${button.base} ${button.primary}`}>
              {welcomeStrings.welcome.ok}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
