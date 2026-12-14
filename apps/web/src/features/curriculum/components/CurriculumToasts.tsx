// The notice of each change of «Mi avance», with «Deshacer», and the one when a change could not be saved.
import { ActionToast } from '../../../shared/ui/Toast';
import type { useCurriculumProgress } from '../hooks/useCurriculumProgress';
import { curriculumToastsStrings as s } from './strings/CurriculumToasts.strings';

export function CurriculumToasts({ avance }: { avance: ReturnType<typeof useCurriculumProgress> }) {
  if (!avance.ready) return null;
  return (
    <>
      {avance.toast ? (
        <ActionToast
          action={s.undo}
          onAction={avance.undo}
          closeLabel={s.close}
          onClose={avance.closeToast}
        >
          {avance.toast.text}
        </ActionToast>
      ) : null}
      {avance.failed ? (
        <ActionToast
          action={s.understood}
          onAction={avance.closeFailed}
          closeLabel={s.close}
          onClose={avance.closeFailed}
          stays
        >
          {s.notSaved}
        </ActionToast>
      ) : null}
    </>
  );
}
