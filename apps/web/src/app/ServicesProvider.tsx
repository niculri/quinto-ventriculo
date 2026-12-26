// The web's external dependencies (session, API, repositories), for the demo or for the site, composed and provided:
// each feature reads its own with its hook (useStudyRepository(), useApi()…), and tests swap them.
import { createStudentData } from '../shared/lib/studentData';
import type { ReactNode } from 'react';
import { PREVIEW_HEADERS, createApiClient } from '../shared/lib/api';
import type { ApiClient } from '../shared/lib/api';
import { localStudyRepository, remoteStudyRepository } from '../features/progress/api/repository';
import type { StudyRepository } from '../features/progress/api/repository';
import { withCardSync } from '../features/progress/api/sync';
import { withDemoHistory } from '../features/stats/api/demo';
import { withDemoCards } from '../features/cards';
import { localQuizRepository, remoteQuizRepository } from '../features/quiz/api/repository';
import type { QuizRepository } from '../features/quiz/api/repository';
import { localAdminRepository, remoteAdminRepository } from '../features/admin/api/repository';
import type { AdminRepository } from '../features/admin/api/repository';
import {
  localAccountRepository,
  remoteAccountRepository,
} from '../features/account/api/repository';
import {
  localReportsRepository,
  remoteReportsRepository,
} from '../features/reports/api/repository';
import type { ReportsRepository } from '../features/reports/api/repository';
import type { AccountRepository } from '../features/account/api/repository';
import { localNewsRepository, remoteNewsRepository } from '../features/news/api/repository';
import type { NewsRepository } from '../features/news/api/repository';
import { NewsRepositoryContext } from '../features/news/api/context';
import {
  localActivityRepository,
  remoteActivityRepository,
} from '../features/usage/api/repository';
import type { ActivityRepository } from '../features/usage/api/repository';
import { ActivityRepositoryContext } from '../features/usage/api/context';
import { DEMO_EMAIL, demoSessionService } from '../features/session/api/demo';
import { siteSessionService } from '../features/session/api/site';
import { supabaseSession } from '../features/session/api/supabase';
import type { SessionService } from '../features/session/api/service';
import { GoogleIdentityContext, SessionServiceContext } from '../features/session/api/context';
import { demoGoogleIdentity } from '../features/session/api/demoGoogle';
import { gisLoader } from '../features/session/api/googleIdentity';
import type { GoogleIdentityLoader } from '../features/session/api/googleIdentity';
import { ApiClientContext } from '../shared/hooks/useApi';
import { StudyRepositoryContext } from '../features/progress/api/context';
import { QuizRepositoryContext } from '../features/quiz/api/context';
import { AdminRepositoryContext, ByPiecesContext } from '../features/admin/api/context';
import { ReportsRepositoryContext } from '../features/reports/api/context';
import { AccountRepositoryContext } from '../features/account/api/context';
import { storageKeys } from '../shared/lib/storage';

export interface Services {
  session: SessionService;
  api: ApiClient;
  study: StudyRepository;
  quiz: QuizRepository;
  admin: AdminRepository;
  reports: ReportsRepository;
  account: AccountRepository;
  news: NewsRepository;
  activity: ActivityRepository;
  adminApi?: ApiClient;
  /** «Publicaciones» goes piece by piece: the site in AWS. */
  byPieces?: boolean;
  /** Google's sign-in button; without it the landing page signs in by redirect only. */
  google?: GoogleIdentityLoader;
}

export function createServices(): Services {
  const inAws = import.meta.env.VITE_SIGN_IN === 'site';
  if (import.meta.env.VITE_DEMO) {
    const session = demoSessionService();
    const token = async () => (await session.current())?.token ?? null;
    const demo = withDemoCards(
      createApiClient(token),
      withCardSync(localStudyRepository(), createApiClient(token), userOf(session)),
    );
    const api = demo.api;
    return {
      session,
      byPieces: inAws,
      google: demoGoogleIdentity(window.localStorage),
      api,
      adminApi: createApiClient(token, '', PREVIEW_HEADERS),
      study: withDemoHistory(demo.study, () => api.catalog()),
      quiz: localQuizRepository(),
      // The demo's user is the site owner, to see the whole panel; `qv-demo-role` = `student` makes it a student, and
      // `admin` an administrator who is not the site owner (for the e2e tests of what they do not see).
      admin: localAdminRepository({
        admin: demoRole() !== 'student',
        owner: demoRole() !== 'admin',
        storage: window.localStorage,
        email: DEMO_EMAIL,
      }),
      reports: localReportsRepository({
        storage: window.localStorage,
        admin: demoRole() !== 'student',
        email: DEMO_EMAIL,
      }),
      account: localAccountRepository({
        storage: window.localStorage,
        email: DEMO_EMAIL,
        exported: demoData,
      }),
      news: localNewsRepository({ storage: window.localStorage }),
      activity: localActivityRepository({ storage: window.localStorage }),
    };
  }
  const session = inAws
    ? siteSessionService()
    : supabaseSession(
        import.meta.env.VITE_USERS_SUPABASE_URL,
        import.meta.env.VITE_USERS_SUPABASE_PUBLISHABLE_KEY,
      );
  const token = async () => (await session.current())?.token ?? null;
  const api = createApiClient(token);
  const data = createStudentData(session);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  return {
    session,
    byPieces: inAws,
    ...(googleClientId ? { google: gisLoader(googleClientId) } : {}),
    api,
    adminApi: createApiClient(token, '', PREVIEW_HEADERS),
    // Before reading their progress, the student's cards follow what the author moved or took out.
    study: withCardSync(remoteStudyRepository(data), api, userOf(session)),
    quiz: remoteQuizRepository(data),
    admin: remoteAdminRepository(data),
    reports: remoteReportsRepository(data),
    account: remoteAccountRepository(data),
    news: remoteNewsRepository(data),
    activity: remoteActivityRepository(data),
  };
}

function demoRole(): string | null {
  try {
    return window.localStorage.getItem(storageKeys.demo.role);
  } catch {
    return null;
  }
}

function demoData() {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key?.startsWith(storageKeys.demo.prefix) || key === storageKeys.demo.session) continue;
    try {
      data[key] = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    } catch {
      data[key] = window.localStorage.getItem(key);
    }
  }
  return data;
}

const userOf = (session: SessionService) => async () => (await session.current())?.user.id ?? null;

export function ServicesProvider({
  services,
  children,
}: {
  services: Services;
  children: ReactNode;
}) {
  return (
    <SessionServiceContext value={services.session}>
      <GoogleIdentityContext value={services.google ?? null}>
        <ApiClientContext value={services.api}>
          <StudyRepositoryContext value={services.study}>
            <QuizRepositoryContext value={services.quiz}>
              <AdminRepositoryContext value={services.admin}>
                <ReportsRepositoryContext value={services.reports}>
                  <AccountRepositoryContext value={services.account}>
                    <NewsRepositoryContext value={services.news}>
                      <ActivityRepositoryContext value={services.activity}>
                        <ByPiecesContext value={services.byPieces ?? false}>
                          {children}
                        </ByPiecesContext>
                      </ActivityRepositoryContext>
                    </NewsRepositoryContext>
                  </AccountRepositoryContext>
                </ReportsRepositoryContext>
              </AdminRepositoryContext>
            </QuizRepositoryContext>
          </StudyRepositoryContext>
        </ApiClientContext>
      </GoogleIdentityContext>
    </SessionServiceContext>
  );
}
