// The usage events' repository (app/ServicesProvider.tsx provides it) and the recorder of the signed-in page, or null
// where nothing is recorded (no session, the privacy policy not accepted, the admin mode, the tests).
import { createContext, use } from 'react';
import type { ActivityRecorder } from './ActivityRecorder';
import type { ActivityRepository } from './repository';

export const ActivityRepositoryContext = createContext<ActivityRepository | null>(null);

export function useActivityRepository(): ActivityRepository {
  const activity = use(ActivityRepositoryContext);
  if (activity === null) throw new Error('useActivityRepository outside <ServicesProvider>');
  return activity;
}

export const ActivityRecorderContext = createContext<ActivityRecorder | null>(null);

export const useActivityRecorder = () => use(ActivityRecorderContext);
