// The review list's checks of the draft's new texts and images, run here in one call: the phrases of process in the
// texts and the images the store does not have.
import { processPhrases } from '@qv/release-review';
import type { ReleaseCheckResult } from '@qv/schema';
import type { MediaStore } from '../ports/media';
import type { ReleaseRepository } from '../ports/releases';
import { missingOnSite } from './mediaPresence';

export async function releaseChecks(
  releases: ReleaseRepository,
  media: MediaStore,
): Promise<ReleaseCheckResult> {
  const inputs = await releases.checkInputs();
  return {
    phrases: processPhrases(inputs.texts),
    missingImages: await missingOnSite(media, inputs.media),
  };
}
