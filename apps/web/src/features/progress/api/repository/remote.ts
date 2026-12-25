// The user's study data (card states, review log, presets, preferences) through the API: the parts of this folder's
// `remote*.ts` over one shared context.
import type { StudentDataClient } from '../../../../shared/lib/studentData';
import type { StudyRepository } from './port';
import { studyContext } from './remoteContext';
import { progressReads } from './remoteProgress';
import { cardReads, logReads } from './remoteReads';
import { deckSettings, preferencesAndPresets } from './remoteSettings';
import { cardSync, writes } from './remoteWrites';

export { CARDS_OF_DECKS_MAX } from './remoteReads';

export function remoteStudyRepository(client: StudentDataClient): StudyRepository {
  const ctx = studyContext(client);
  return {
    ...cardReads(ctx),
    ...logReads(ctx),
    ...preferencesAndPresets(ctx),
    ...deckSettings(ctx),
    ...progressReads(ctx),
    ...writes(ctx),
    ...cardSync(ctx),
  };
}
