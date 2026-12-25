// Tests what every part of the study adapter shares: how a refusal reads and the card-sync header of the writes.
import { describe, expect, it } from 'vitest';
import { remoteStudyRepository } from '../';
import { answeredClient, refusal } from '../../../../../test/studentData';
import type { DataAnswer, DataRequest } from '../../../../../test/studentData';

function repo(answer: (request: DataRequest) => DataAnswer | undefined) {
  const { client, requests } = answeredClient(answer);
  return { study: remoteStudyRepository(client), requests };
}

const REF = { noteGuid: 'g', ord: 0, deckId: 'd1' };

describe('a refusal of the database', () => {
  it('the day’s cap of changes says to go on tomorrow; any other cap, that nothing more fits', async () => {
    const daily = repo(() => refusal('P0001', 'quota_exceeded', 'changes'));
    await expect(daily.study.suspend([REF], false)).rejects.toThrow(
      'No se pudo suspender: llegaste al máximo de cambios de un día. Sigue mañana.',
    );
    const storage = repo(() => refusal('P0001', 'quota_exceeded', 'rows'));
    await expect(storage.study.suspend([REF], false)).rejects.toThrow(
      'No se pudo suspender: llegaste al máximo que se puede guardar.',
    );
  });

  it('another refusal is said with what failed and the database’s message', async () => {
    const { study } = repo(() => refusal('42501', 'not_allowed'));
    await expect(study.answeredDecks()).rejects.toThrow(
      'No se pudo leer tus mazos estudiados: not_allowed',
    );
  });
});

describe('the card sync of each write', () => {
  it('a write carries up to which content change the page read only once it read it', async () => {
    const { study, requests } = repo((r) =>
      r.name === 'read_card_sync' ? { body: [{ synced_to: 42, repair_from: 40 }] } : undefined,
    );
    await study.setFlag(REF, 1);
    expect(requests.at(-1)!.headers.get('x-card-sync')).toBeNull();
    expect(await study.cardsSyncedTo()).toBe(40);
    await study.setFlag(REF, 2);
    expect(requests.at(-1)!.headers.get('x-card-sync')).toBe('42');
  });
});
