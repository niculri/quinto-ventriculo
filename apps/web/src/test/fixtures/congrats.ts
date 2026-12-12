// The final-review figures of a student with nothing special: the base the congratulation tests change one thing in.
import type { CongratsInfo } from '@qv/study';

export const CONGRATS_BASE: CongratsInfo = {
  learnMessage: '',
  reviewLimitReached: false,
  newLimitReached: false,
  buried: false,
  dueTomorrow: 0,
  inactiveNew: 0,
  nothingActive: false,
  unchosenNew: 0,
  unchosenBy: { priorities: false, regions: false, sources: false },
  exam: null,
};
