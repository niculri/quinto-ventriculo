// Tests the usage hooks of the context: the repository the app provides (or a failure naming itself outside it) and the
// recorder, null where nothing is recorded.
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useActivityRecorder, useActivityRepository, ActivityRepositoryContext } from '../context';
import { localActivityRepository } from '../repository';

describe('the usage context', () => {
  it('gives the provided repository', () => {
    const repo = localActivityRepository();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ActivityRepositoryContext value={repo}>{children}</ActivityRepositoryContext>
    );
    expect(renderHook(() => useActivityRepository(), { wrapper }).result.current).toBe(repo);
  });

  it('outside the provider the repository fails with its name, and there is no recorder', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useActivityRepository())).toThrow(
      'useActivityRepository outside <ServicesProvider>',
    );
    expect(renderHook(() => useActivityRecorder()).result.current).toBeNull();
  });
});
