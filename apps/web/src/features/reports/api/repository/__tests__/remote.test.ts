// Tests the reports repository through the API: what report_content() and the panel's functions are asked, each
// refusal says what the page should, and the answers come with the page's names.
import { describe, expect, it } from 'vitest';
import { answeredClient, refusal } from '../../../../../test/studentData';
import { REPORT_MESSAGES, ReportError, remoteReportsRepository } from '..';
import type { NewReport } from '..';

function repoAnswering(answer: Parameters<typeof answeredClient>[0]) {
  const { client, requests } = answeredClient(answer);
  const asked = () => requests.map((r) => [r.name, r.args]);
  return { repo: remoteReportsRepository(client), asked };
}
const giving = (body: unknown) => repoAnswering(() => ({ body }));
const refused = (message: string, code = 'P0001') =>
  repoAnswering(() => refusal(code, message)).repo;

const REPORT: NewReport = {
  kind: 'card',
  id: 'g:0',
  code: null,
  version: null,
  location: {},
  category: 'fact',
  comment: 'mal',
};

describe('the refusals of the database', () => {
  it.each([
    ['report_daily_limit', REPORT_MESSAGES.dailyLimit],
    ['report_place_limit', REPORT_MESSAGES.placeLimit],
    ['report_blocked', REPORT_MESSAGES.blocked],
    ['nothing_open', REPORT_MESSAGES.nothingOpen],
    ['nothing_to_reopen', REPORT_MESSAGES.nothingOpen],
    ['admin_stays', REPORT_MESSAGES.adminStays],
    ['session_closed', REPORT_MESSAGES.sessionClosed],
    ['admin_only', REPORT_MESSAGES.adminOnly],
    ['something else', REPORT_MESSAGES.offline],
  ])('%s says «%s»', async (message, said) => {
    const e: unknown = await refused(message)
      .send(REPORT)
      .catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ReportError);
    expect((e as ReportError).message).toBe(said);
  });

  it('a request without an answer says it is the connection', async () => {
    const { repo } = repoAnswering(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(repo.send(REPORT)).rejects.toThrow(REPORT_MESSAGES.offline);
  });

  it('a closed session is also its code, whatever the message', async () => {
    await expect(refused('JWT expired', '28000').reopen('r1')).rejects.toThrow(
      REPORT_MESSAGES.sessionClosed,
    );
  });

  it('every call says the refusal: mine, the queue, resolving, reopening and blocking', async () => {
    const repo = refused('admin_only');
    for (const call of [
      () => repo.mine(),
      () => repo.queue(),
      () => repo.openCount(),
      () =>
        repo.resolve({
          kind: 'card',
          targetId: 'g:0',
          status: 'fixed',
          note: null,
          fixedVersion: 2,
        }),
      () => repo.setBlocked('u', true),
    ]) {
      await expect(call()).rejects.toThrow(REPORT_MESSAGES.adminOnly);
    }
  });
});

describe('a student’s reports', () => {
  it('sends the report as `p`, and reads their own with the page’s names', async () => {
    const mine = {
      id: 'r1',
      kind: 'card',
      target_id: 'g:0',
      code: null,
      version: null,
      category: 'fact',
      comment: 'mal',
      location: {},
      created_at: '2026-05-01T00:00:00Z',
      resolution: null,
    };
    const { repo, asked } = repoAnswering((r) => ({
      body: r.name === 'my_reports' ? [mine] : null,
    }));
    await repo.send(REPORT);
    expect(await repo.mine()).toEqual([
      {
        id: 'r1',
        kind: 'card',
        targetId: 'g:0',
        code: null,
        version: null,
        category: 'fact',
        comment: 'mal',
        location: {},
        createdAt: '2026-05-01T00:00:00Z',
        resolution: null,
      },
    ]);
    expect(asked()).toEqual([
      ['report_content', { p: REPORT }],
      ['my_reports', {}],
    ]);
  });
});

describe('the panel', () => {
  it('the people blocked come with the page’s names', async () => {
    const { repo } = giving({
      open: [],
      resolved: [],
      blocked: [
        { id: 'u1', name: null, email: 'alguien@ug.uchile.cl', blocked_at: '2026-05-01T00:00:00Z' },
      ],
    });
    expect((await repo.queue()).blocked).toEqual([
      { id: 'u1', name: null, email: 'alguien@ug.uchile.cl', blockedAt: '2026-05-01T00:00:00Z' },
    ]);
  });

  it('counts the open ones, reopens a decision and blocks who reports', async () => {
    const { repo, asked } = repoAnswering((r) => ({
      body: r.name === 'admin_open_report_count' ? 3 : null,
    }));
    expect(await repo.openCount()).toBe(3);
    await repo.reopen('res-1');
    await repo.setBlocked('u1', true);
    expect(asked()).toEqual([
      ['admin_open_report_count', {}],
      ['admin_reopen_reports', { p: { resolution_id: 'res-1' } }],
      ['admin_set_report_block', { p: { user_id: 'u1', blocked: true } }],
    ]);
  });

  it.each([
    ['wont_fix', null],
    ['fixed', 9],
  ] as const)('a «%s» decision sends the version %s', async (status, sent) => {
    const { repo, asked } = giving({ resolved: 1 });
    const resolved = await repo.resolve({
      kind: 'note',
      targetId: 'n',
      status,
      note: 'no',
      fixedVersion: 9,
    });
    expect(resolved).toBe(1);
    expect(asked()).toEqual([
      [
        'admin_resolve_reports',
        { p: { kind: 'note', target_id: 'n', status, note: 'no', fixed_version: sent } },
      ],
    ]);
  });
});
