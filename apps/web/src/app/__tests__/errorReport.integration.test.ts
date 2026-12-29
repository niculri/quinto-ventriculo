// Tests public/error-report.js, the classic script that reports a page that failed before or outside the app: a file
// that did not load, an error nothing caught and a page left blank. It runs the real file in this window.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInThisContext } from 'node:vm';
import { LEGAL_VERSIONS } from '@qv/schema';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SOURCE = readFileSync(
  resolve(import.meta.dirname, '../../../public/error-report.js'),
  'utf8',
);

type Sent = {
  kind: string;
  page: string;
  message: string;
  version: string;
  stack: string;
  viewport: string;
};
let sent: Sent[];
let listeners: [
  string,
  EventListenerOrEventListenerObject,
  boolean | AddEventListenerOptions | undefined,
][];

function load() {
  // The script adds its listeners to window: they are taken off after each test.
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation((type, fn, options) => {
    listeners.push([type, fn, options]);
    add(type, fn, options);
  });
  runInThisContext(SOURCE);
}

beforeEach(() => {
  sent = [];
  listeners = [];
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: (_url: string, body: string) => {
      sent.push(JSON.parse(body) as Sent);
      return true;
    },
  });
  document.body.innerHTML = '<div id="root"></div>';
  document.head.innerHTML = '<script type="module" src="/assets/index.CXEF97yv.js"></script>';
  window.history.replaceState(null, '', '/semesters/2?q=secreto#parte');
});

afterEach(() => {
  for (const [type, fn, options] of listeners) window.removeEventListener(type, fn, options);
  vi.restoreAllMocks();
  vi.useRealTimers();
  delete (window as unknown as { __qvReportError?: unknown }).__qvReportError;
});

describe('public/error-report.js', () => {
  it('reports a script that did not load, with the path alone and the version of the page', () => {
    load();
    const script = document.createElement('script');
    script.src = `${location.origin}/assets/StudyPage.OLD123.js`;
    document.body.append(script);
    script.dispatchEvent(new Event('error'));
    expect(sent).toEqual([
      {
        kind: 'chunk',
        page: '/semesters/2',
        message: 'No cargó /assets/StudyPage.OLD123.js',
        version: 'CXEF97yv',
        stack: '',
        viewport: '1024x768',
      },
    ]);
  });

  it('reports an error nothing caught and a rejected promise, without emails nor tokens', () => {
    load();
    window.dispatchEvent(
      new ErrorEvent('error', { message: 'falló para ana@ug.uchile.cl', filename: '', lineno: 0 }),
    );
    const reason = new Error('token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9 vencido');
    const rejection = new Event('unhandledrejection') as Event & { reason: unknown };
    rejection.reason = reason;
    window.dispatchEvent(rejection);
    expect(sent.map((s) => [s.kind, s.message])).toEqual([
      ['unhandled', 'falló para (correo)'],
      ['unhandled', 'token … vencido'],
    ]);
  });

  it('sends the stack of an error, line by line, without the origin, emails nor tokens', () => {
    load();
    const error = new Error('falló');
    error.stack = [
      'Error: falló para ana@ug.uchile.cl',
      `    at f (${location.origin}/assets/index.CXEF97yv.js:3:1120)   `,
      `    at g (${location.origin}/assets/${'a'.repeat(30)}.js:1:2)`,
      ...Array.from({ length: 20 }, (_, i) => `    at h${String(i)} (${'b'.repeat(300)})`),
    ].join('\n');
    window.dispatchEvent(new ErrorEvent('error', { message: 'falló', error }));
    const rejection = new Event('unhandledrejection') as Event & { reason: unknown };
    rejection.reason = 'solo texto';
    window.dispatchEvent(rejection);
    const lines = sent[0]!.stack.split('\n');
    expect(lines.slice(0, 3)).toEqual([
      'Error: falló para (correo)',
      '    at f (/assets/index.CXEF97yv.js:3:1120)',
      '    at g (/assets/….js:1:2)',
    ]);
    expect(lines).toHaveLength(15);
    expect(sent[0]!.stack.length).toBeLessThanOrEqual(1500);
    expect(sent[1]).toMatchObject({ message: 'solo texto', stack: '' });
  });

  it('keeps the frames of Safari and Firefox, whose `name@file` is not an email', () => {
    load();
    const error = new Error('falló');
    error.stack = [
      `deckRows@${location.origin}/assets/DeckPage.C1x9Qa2b.js:1:4821`,
      `@${location.origin}/assets/index.CXEF97yv.js:8:100`,
      'promiseReactionJob@[native code]',
      'de ana.prueba@ug.uchile.cl',
    ].join('\n');
    window.dispatchEvent(new ErrorEvent('error', { message: 'falló', error }));
    expect(sent[0]!.stack.split('\n')).toEqual([
      'deckRows@/assets/DeckPage.C1x9Qa2b.js:1:4821',
      '@/assets/index.CXEF97yv.js:8:100',
      'promiseReactionJob@[native code]',
      'de (correo)',
    ]);
  });

  it('a window without a size sends none', () => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(0);
    load();
    (window as unknown as { __qvReportError: (k: string, m: string) => void }).__qvReportError(
      'render',
      'uno',
    );
    expect(sent[0]!.viewport).toBe('');
  });

  it('reports an error of the app with where it came from, without the origin', () => {
    load();
    window.dispatchEvent(
      new ErrorEvent('error', {
        message: 'x is undefined',
        filename: `${location.origin}/assets/index.CXEF97yv.js`,
        lineno: 12,
      }),
    );
    expect(sent.map((s) => [s.kind, s.message])).toEqual([
      ['unhandled', 'x is undefined (/assets/index.CXEF97yv.js:12)'],
    ]);
  });

  it('the files of one failed load are one report, and none of a page being left', () => {
    vi.useFakeTimers();
    load();
    const failed = (name: string) => {
      const link = document.createElement('link');
      link.href = `${location.origin}/assets/${name}.js`;
      document.head.append(link);
      link.dispatchEvent(new Event('error'));
    };
    failed('uno');
    failed('dos');
    vi.advanceTimersByTime(10_000);
    failed('tres');
    vi.advanceTimersByTime(10_000);
    window.dispatchEvent(new Event('pagehide'));
    failed('cuatro');
    window.dispatchEvent(new Event('pageshow'));
    failed('cinco');
    expect(sent.map((s) => s.message)).toEqual([
      'No cargó /assets/uno.js',
      'No cargó /assets/tres.js',
      'No cargó /assets/cinco.js',
    ]);
  });

  it('does not report what is not the site: files of someone else, pictures, extensions, the browser itself', () => {
    load();
    const blocked = document.createElement('script');
    blocked.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    document.body.append(blocked);
    blocked.dispatchEvent(new Event('error'));
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = 'https://fonts.example.test/inter.css';
    document.head.append(sheet);
    sheet.dispatchEvent(new Event('error'));
    const picture = document.createElement('img');
    picture.src = `${location.origin}/api/media/figura.png`;
    document.body.append(picture);
    picture.dispatchEvent(new Event('error'));
    for (const init of [
      { message: 'x is not defined', filename: 'chrome-extension://abc/content.js', lineno: 3 },
      { message: 'Script error.', filename: '', lineno: 0 },
      { message: 'ResizeObserver loop completed with undelivered notifications.' },
      { message: "undefined is not an object (evaluating 'window.ethereum.selectedAddress')" },
    ]) {
      window.dispatchEvent(new ErrorEvent('error', init));
    }
    expect(sent).toEqual([]);
  });

  it('reports a page of the app that could not be imported, which no element reports', () => {
    vi.useFakeTimers();
    load();
    const failure = Object.assign(new Event('vite:preloadError', { cancelable: true }), {
      payload: new TypeError(
        `Failed to fetch dynamically imported module: ${location.origin}/assets/PrivacyPage.OLD123.js`,
      ),
    });
    window.dispatchEvent(failure);
    expect(failure.defaultPrevented).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(sent.map((s) => [s.kind, s.message])).toEqual([
      ['chunk', 'Failed to fetch dynamically imported module: /assets/PrivacyPage.OLD123.js'],
    ]);
  });

  it('a failed import without a message is reported all the same', () => {
    vi.useFakeTimers();
    load();
    window.dispatchEvent(new Event('vite:preloadError'));
    vi.advanceTimersByTime(1000);
    expect(sent.map((s) => [s.kind, s.message])).toEqual([['chunk', 'No cargó un archivo']]);
  });

  describe('a file of the app that did not load, and the import that fails with it', () => {
    const failedLink = () => {
      const script = document.createElement('script');
      script.src = `${location.origin}/assets/PrivacyPage.OLD123.js`;
      document.body.append(script);
      script.dispatchEvent(new Event('error'));
    };
    const failedImport = () =>
      window.dispatchEvent(
        Object.assign(new Event('vite:preloadError'), {
          payload: new TypeError('Importing failed'),
        }),
      );

    it('are one report when the <link> fails first, as in Chromium', () => {
      vi.useFakeTimers();
      load();
      failedLink();
      failedImport();
      vi.advanceTimersByTime(1000);
      expect(sent.map((s) => s.message)).toEqual(['No cargó /assets/PrivacyPage.OLD123.js']);
    });

    it('and one when the import fails first, as in WebKit', () => {
      vi.useFakeTimers();
      load();
      failedImport();
      vi.advanceTimersByTime(500);
      failedLink();
      vi.advanceTimersByTime(500);
      expect(sent.map((s) => s.message)).toEqual(['No cargó /assets/PrivacyPage.OLD123.js']);
    });
  });

  it('reports a page left blank 8 seconds after it loaded, and not one that mounted', () => {
    vi.useFakeTimers();
    load();
    window.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(7999);
    expect(sent).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(sent.map((s) => s.kind)).toEqual(['boot']);

    sent = [];
    document.getElementById('root')!.append(document.createElement('main'));
    window.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(8000);
    expect(sent).toEqual([]);
  });

  it('sends the same error once and at most 5 a page', () => {
    load();
    const report = (window as unknown as { __qvReportError: (k: string, m: string) => void })
      .__qvReportError;
    report('render', 'uno');
    report('render', 'uno');
    for (const m of ['dos', 'tres', 'cuatro', 'cinco', 'seis']) report('render', m);
    expect(sent.map((s) => s.message)).toEqual(['uno', 'dos', 'tres', 'cuatro', 'cinco']);
  });

  describe('with a session open', () => {
    const PRIVACY = LEGAL_VERSIONS.privacy.version;
    const supabase = (user: string, extra: object = {}) => {
      localStorage.setItem(
        'sb-abcdef-auth-token',
        JSON.stringify({
          access_token: 'token-de-prueba',
          expires_at: Date.now() / 1000 + 3600,
          user: { id: user },
          ...extra,
        }),
      );
    };
    const mark = (privacy: string, user = 'cuenta-1') => {
      localStorage.setItem('qv-privacy-accepted', JSON.stringify({ privacy, user }));
    };
    beforeEach(() => {
      document.head.insertAdjacentHTML(
        'afterbegin',
        `<meta name="qv-privacy-version" content="${PRIVACY}">`,
      );
    });
    afterEach(() => {
      localStorage.clear();
    });
    const sentWith = () => {
      const fetch = vi
        .spyOn(window, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }));
      load();
      (window as unknown as { __qvReportError: (k: string, m: string) => void }).__qvReportError(
        'render',
        'uno',
      );
      return fetch;
    };
    const wentAlone = () => {
      const fetch = sentWith();
      expect(sent.map((s) => s.message)).toEqual(['uno']);
      expect(fetch).not.toHaveBeenCalled();
    };

    it('goes by fetch with the token Supabase keeps once its account accepted the policy in force, never in the body', () => {
      supabase('cuenta-1');
      mark(PRIVACY);
      const fetch = sentWith();
      expect(sent).toEqual([]);
      const init = fetch.mock.calls[0]![1]!;
      expect(init.headers).toEqual({ Authorization: 'Bearer token-de-prueba' });
      expect(init.body as string).not.toContain('token-de-prueba');
    });

    it('the demo’s session goes with its token once accepted', () => {
      localStorage.setItem('qv-demo-session', '1');
      mark(PRIVACY, '00000000-0000-4000-8000-0000000000de');
      expect(sentWith().mock.calls[0]![1]!.headers).toEqual({ Authorization: 'Bearer demo-local' });
    });

    it.each([
      ['an expired token', { expires_at: 1 }],
      ['a value without a token', { access_token: undefined }],
      ['a session without its account', { user: undefined }],
    ])('%s goes alone, by sendBeacon', (_what, extra) => {
      localStorage.setItem('otra-cosa', 'x');
      supabase('cuenta-1', extra);
      mark(PRIVACY);
      wentAlone();
    });

    it('a session that is not JSON goes alone', () => {
      localStorage.setItem('sb-abcdef-auth-token', '{roto');
      mark(PRIVACY);
      wentAlone();
    });

    it('before accepting the policy in force it goes alone: no mark, an older version, or another account’s', () => {
      supabase('cuenta-1');
      wentAlone();
      for (const [privacy, user] of [
        [`${PRIVACY}0`, 'cuenta-1'],
        [PRIVACY, 'cuenta-2'],
      ] as const) {
        sent = [];
        vi.restoreAllMocks();
        mark(privacy, user);
        wentAlone();
      }
      localStorage.setItem('qv-demo-session', '1');
      localStorage.removeItem('qv-privacy-accepted');
      sent = [];
      vi.restoreAllMocks();
      wentAlone();
    });

    it('a mark that is not JSON or has no account, or a page that names no version, goes alone', () => {
      supabase('cuenta-1');
      localStorage.setItem('qv-privacy-accepted', '{roto');
      wentAlone();
      sent = [];
      vi.restoreAllMocks();
      localStorage.setItem('qv-privacy-accepted', JSON.stringify({ privacy: PRIVACY }));
      wentAlone();
      sent = [];
      vi.restoreAllMocks();
      mark(PRIVACY);
      document.querySelector('meta[name="qv-privacy-version"]')!.remove();
      wentAlone();
    });

    describe('of the site’s own login, in a cookie', () => {
      beforeEach(() => {
        document.cookie = 'qv-signed-in=1';
        localStorage.setItem('qv-user', JSON.stringify({ id: 'cuenta-1' }));
      });
      afterEach(() => {
        document.cookie = 'qv-signed-in=; Max-Age=0';
      });

      it('goes by sendBeacon, with the cookie, once its account accepted', () => {
        mark(PRIVACY);
        wentAlone();
      });

      it.each([
        ['has not accepted', () => undefined],
        ['is another one’s', () => mark(PRIVACY, 'cuenta-2')],
        ['is not known', () => localStorage.removeItem('qv-user')],
        [
          'left and the API did not hear it',
          () => {
            document.cookie = 'qv-signed-in=; Max-Age=0';
            localStorage.removeItem('qv-user');
            localStorage.setItem('qv-leaving', '1');
          },
        ],
        ['cannot be read', () => localStorage.setItem('qv-user', '{roto')],
      ])('goes without the cookie when the account %s', (_what, prepare) => {
        prepare();
        const fetch = sentWith();
        expect(sent).toEqual([]);
        expect(fetch.mock.calls[0]![1]).toMatchObject({ credentials: 'omit', headers: {} });
      });
    });

    it('a browser whose storage is blocked sends alone', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      wentAlone();
    });
  });

  it('without sendBeacon it uses fetch, and an error in either never escapes', () => {
    Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: undefined });
    const fetch = vi.spyOn(window, 'fetch').mockRejectedValue(new Error('sin red'));
    load();
    const report = (window as unknown as { __qvReportError: (k: string, m: string) => void })
      .__qvReportError;
    expect(() => report('render', 'uno')).not.toThrow();
    expect(fetch).toHaveBeenCalledWith(
      '/api/client-error',
      expect.objectContaining({ method: 'POST', keepalive: true, headers: {} }),
    );
  });
});
