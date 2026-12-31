// In-page fullscreen mode for Anki study screens: hides the site's top bar via FocusMode.
import { useFullscreen } from '../../../shared/ui/useFullscreen';

export function useStudyFullscreen(): { fullscreen: boolean; toggle: () => void } {
  return useFullscreen();
}
