// What every port does when its part is not configured: what only reports does nothing, what reads or writes fails loudly.
import { describe, expect, it } from 'vitest';
import { NO_CARD_QUALITY } from '../cardQuality';
import { NO_CLIENT_ERRORS, NO_CLIENT_ERRORS_READER } from '../clientErrors';
import { NO_CONTENT_VERSION } from '../contentVersion';
import { NO_DEEP_HEALTH } from '../health';
import { NO_RELEASES } from '../releases';
import { NO_SETTINGS_REPOSITORY } from '../settings';
import { NO_UNPUBLISHED } from '../unpublished';
import { NO_RATE_LIMIT } from '../rateLimit';
import { NO_SERVER_METRICS } from '../servers';
import { NO_TRAFFIC, NO_TRAFFIC_READER } from '../traffic';
import { NO_DAILY_FIGURES, NO_USAGE_EVENTS, NO_USAGE_OPENS, NO_USAGE_STATS } from '../usage';

describe('the parts that only report', () => {
  it('a point that nobody listens to is lost without an error, never held back', () => {
    expect(() => {
      NO_USAGE_EVENTS.record({ kind: 'note', path: '/x' });
      NO_TRAFFIC.record({ area: 'material', status: 200, ms: 1 });
      NO_CLIENT_ERRORS.record({
        kind: 'boot',
        page: '/',
        message: 'm',
        version: 'v',
        stack: '',
        viewport: '',
        os: '',
        browser: '',
        phone: null,
        account: null,
      });
    }).not.toThrow();
  });
});

describe('the limits', () => {
  it('without a limiter nothing is refused', async () => {
    expect(await NO_RATE_LIMIT.allow('ana')).toBe(true);
  });
});

describe('the parts that read or write', () => {
  it.each([
    ['opens', () => NO_USAGE_OPENS.read(), 'opens'],
    ['usage figures', () => NO_USAGE_STATS.stats('t', { decks: {}, quizzes: {} }), 'usage figures'],
    ['atlas figures', () => NO_USAGE_STATS.atlas('t'), 'usage figures'],
    ['activity figures', () => NO_USAGE_STATS.activity('t'), 'usage figures'],
    ['card quality', () => NO_CARD_QUALITY.read('t', { decks: [], limit: 1 }), 'card quality'],
    ['errors of the browsers', () => NO_CLIENT_ERRORS_READER.read(30), 'errors'],
    ['figures by day', () => NO_DAILY_FIGURES.read(), 'figures by day'],
    ['servers', () => NO_SERVER_METRICS.read({ from: 0, seconds: 1, count: 1 }), 'servers'],
    ['traffic', () => NO_TRAFFIC_READER.read(0, 1), 'traffic'],
    ['deep health', () => NO_DEEP_HEALTH.run(), 'deep health'],
    ['unpublished record', () => NO_UNPUBLISHED.log(), 'unpublished'],
    ['site settings (read)', () => NO_SETTINGS_REPOSITORY.get(), 'site settings'],
    ['site settings (write)', () => NO_SETTINGS_REPOSITORY.set({ by: 'x' }), 'site settings'],
    ['release summary', () => NO_RELEASES.summaryJson(), 'release'],
    ['release log', () => NO_RELEASES.log(), 'release'],
    ['release revert', () => NO_RELEASES.revert(1, 'x'), 'release'],
    ['content version', () => NO_CONTENT_VERSION.current(), 'content version'],
  ])('%s is rejected with a message that says what is missing', async (_name, call, word) => {
    await expect(call()).rejects.toThrow(new RegExp(`${word}.*not configured`, 'i'));
  });
});
