// Tests useFrictionWatch: detects 3 rapid clicks on one element and slow initial page loads, and stays off when disabled.
import { renderHook } from '@testing-library/react';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UsageOpenRequest } from '@qv/schema';
import { ApiClientContext } from '../../../../shared/hooks/useApi';
import { fakeApi } from '../../../../test/fakes/api';
import { forgetLastSearch } from '../../api/count';
import { useFrictionWatch } from '../useFrictionWatch';

afterEach(() => {
  forgetLastSearch();
  vi.restoreAllMocks();
});

describe('useFrictionWatch', () => {
  it('reports rage clicks (3 in 1 s on one target) and slow loads when enabled, and nothing when disabled', () => {
    const sent: UsageOpenRequest[] = [];
    const api = fakeApi({
      usageOpen: async (body) => {
        sent.push(body);
        return { ok: true };
      },
    });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(ApiClientContext, { value: api }, children);

    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
      { domContentLoadedEventEnd: 4200 } as PerformanceNavigationTiming,
    ]);

    // Disabled does nothing.
    const off = renderHook(() => useFrictionWatch('/home', false), { wrapper });
    const btn = document.createElement('button');
    document.body.append(btn);
    btn.click();
    btn.click();
    btn.click();
    expect(sent).toEqual([]);
    off.unmount();

    // Enabled reports slow_load once and rage_click on 3 rapid clicks on the same element.
    const on = renderHook(() => useFrictionWatch('/semesters/2/courses/anatomia-2', true), {
      wrapper,
    });
    expect(sent).toEqual([
      { kind: 'friction', issue: 'slow_load', page: '/semesters/:n/courses/:course' },
    ]);

    const other = document.createElement('button');
    document.body.append(other);
    btn.click();
    other.click();
    btn.click();
    btn.click();
    btn.click();
    expect(sent).toEqual([
      { kind: 'friction', issue: 'slow_load', page: '/semesters/:n/courses/:course' },
      { kind: 'friction', issue: 'rage_click', page: '/semesters/:n/courses/:course' },
    ]);

    btn.remove();
    other.remove();
    on.unmount();
  });
});
