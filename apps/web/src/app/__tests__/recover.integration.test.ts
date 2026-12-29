// Tests public/recover.js, the classic script that brings back a page whose app never started. It runs the real file
// in this window.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInThisContext } from 'node:vm';
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storageKeys } from '../../shared/lib/storage';

const SOURCE = readFileSync(resolve(import.meta.dirname, '../../../public/recover.js'), 'utf8');

let listeners: Parameters<typeof window.addEventListener>[];
const reload = vi.fn();

function failedEntry(type = 'module') {
  const script = document.createElement('script');
  script.type = type;
  document.body.append(script);
  script.dispatchEvent(new Event('error'));
}
const notice = () => screen.queryByRole('alert');

beforeEach(() => {
  listeners = [];
  vi.useFakeTimers();
  vi.stubGlobal('location', { reload });
  document.body.innerHTML = '<div id="root"></div>';
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation(
    (...args: Parameters<typeof window.addEventListener>) => {
      listeners.push(args);
      add(...args);
    },
  );
  runInThisContext(SOURCE);
});

afterEach(() => {
  for (const args of listeners) window.removeEventListener(...args);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  reload.mockReset();
  sessionStorage.clear();
});

describe('public/recover.js', () => {
  it('loads the page again once when its main file is gone, and the second time says so', () => {
    failedEntry();
    expect(reload).toHaveBeenCalledOnce();
    expect(Number(sessionStorage.getItem(storageKeys.reloadedAt))).toBe(Date.now());
    expect(notice()).toBeNull();
    failedEntry();
    expect(reload).toHaveBeenCalledOnce();
    expect(notice()).toHaveTextContent('No se pudo cargar la página');
    fireEvent.click(screen.getByRole('button', { name: 'Recargar' }));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('without a connection, or without storage, it does not reload by itself', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    failedEntry();
    expect(notice()).toBeInTheDocument();
    online.mockRestore();
    document.getElementById('root')!.replaceChildren();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    failedEntry();
    expect(notice()).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it('leaves alone an app that started and the files that are not the app', () => {
    failedEntry('text/javascript');
    document.getElementById('root')!.append(document.createElement('main'));
    failedEntry();
    window.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(8000);
    expect(reload).not.toHaveBeenCalled();
    expect(notice()).toBeNull();
  });

  it('says so in a page still blank 8 seconds after it loaded', () => {
    window.dispatchEvent(new Event('load'));
    vi.advanceTimersByTime(7999);
    expect(notice()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(notice()).toBeInTheDocument();
  });
});
