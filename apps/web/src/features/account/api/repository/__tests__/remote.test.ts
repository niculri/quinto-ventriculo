// Tests the account repository through the API: the download is saved as it comes, and every way a call can fail ends
// in an AccountError the page can say.
import { describe, expect, it } from 'vitest';
import { answeredClient, refusal } from '../../../../../test/studentData';
import { AccountError, accountError, remoteAccountRepository } from '..';

function repoAnswering(answer?: Parameters<typeof answeredClient>[0], signedIn = true) {
  const { client, requests } = answeredClient(answer, signedIn);
  return { repo: remoteAccountRepository(client), requests };
}

describe('downloading the data', () => {
  it('asks export_my_data and gives what came as a JSON file', async () => {
    const { repo, requests } = repoAnswering(() => ({ body: { a: 1 } }));
    const blob = await repo.exportData();
    expect(await blob.text()).toBe('{"a":1}');
    expect(blob.type).toBe('application/json');
    expect(requests.map((r) => [r.name, r.args])).toEqual([['export_my_data', {}]]);
  });

  it('without a session it says the session closed, and asks nothing', async () => {
    const { repo, requests } = repoAnswering(undefined, false);
    await expect(repo.exportData()).rejects.toMatchObject({ code: 'session_closed' });
    expect(requests).toEqual([]);
  });

  it('a network failure is «unknown»', async () => {
    const { repo } = repoAnswering(() => {
      throw new TypeError('offline');
    });
    await expect(repo.exportData()).rejects.toMatchObject({ code: 'unknown' });
  });

  it.each([
    [401, { message: 'session_closed' }, 'session_closed'],
    [502, null, 'unknown'],
  ])('a reply %i with %j is «%s»', async (status, body, code) => {
    const { repo } = repoAnswering(() => ({ status, body }));
    await expect(repo.exportData()).rejects.toMatchObject({ code });
  });
});

describe('the refusals of the other calls', () => {
  it('a refused call gives the code the database sent', async () => {
    const { repo, requests } = repoAnswering(() => refusal('42501', 'admin_account'));
    await expect(repo.requestDeletion('a@b.cl')).rejects.toMatchObject({ code: 'admin_account' });
    expect(requests.map((r) => [r.name, r.args])).toEqual([
      ['request_account_deletion', { confirm_email: 'a@b.cl' }],
    ]);
  });

  it('an AccountError passes as it is; something that is not an object is «unknown»', () => {
    const own = new AccountError('email_mismatch', 'propio');
    expect(accountError(own)).toBe(own);
    expect(accountError('session_closed').code).toBe('unknown');
    expect(accountError(null).code).toBe('unknown');
  });
});
