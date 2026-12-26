// Saving a bundle of fixtures through the importer's real CloudTarget, for the tests of the content database.
import { moveClock } from '@qv/test-setup/clock';
import type { CloudTarget, SaveScope } from '@qv/importer';
import { bundleOf } from './importFixtures';
import type { Parts } from './importFixtures';

export const saveParts = (target: CloudTarget, parts: Parts, scope?: SaveScope) => {
  const { bundle, media } = bundleOf(parts);
  return target.save(bundle, media, scope);
};

/** Moves the clock on, so that two writes get different times. */
export const tick = () => {
  moveClock(15);
};
