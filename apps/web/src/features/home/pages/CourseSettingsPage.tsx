// «Opciones» → «Tus ramos»: the courses the student studies, completed or took out, each with a list to change it,
// saved with «Guardar».

import { boxGrid, pageTitle } from '../../../shared/ui/styles';
import { Link } from 'react-router';
import { useTitle } from '../../../shared/hooks/useTitle';
import { paths } from '../../../shared/lib/paths';
import { Skeleton } from '../../../shared/ui/Loading';
import { ErrorWithRetry } from '../../../shared/ui/Notice';
import { SaveControls } from '../../../shared/ui/SaveControls';
import { SettingsLayout } from '../../settings/components/SettingsLayout';
import { CourseStatusList } from '../components/CourseStatusList';
import { useCourseSettings } from '../hooks/useCourseSettings';
import { courseSettingsPageStrings as s } from './strings/CourseSettingsPage.strings';

export function CourseSettingsPage() {
  useTitle(s.title);
  return (
    <SettingsLayout>
      <CourseSettings />
    </SettingsLayout>
  );
}

function CourseSettings() {
  const f = useCourseSettings();
  return (
    <div>
      <div className="sticky top-16 z-10 -mx-1 -mt-2 sm:-mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-bg px-1 py-2">
        <h1 className={pageTitle}>{s.title}</h1>
        {f.ready ? (
          <SaveControls dirty={f.dirty} saved={f.saved} saving={f.saving} onSave={f.save} />
        ) : (
          <Skeleton className="h-10 w-40" />
        )}
      </div>
      <p className="mt-1 text-sm text-muted">{s.intro}</p>
      {f.ready ? (
        <>
          {f.error ? (
            <p role="alert" className="mt-3 text-sm text-state-learn">
              {s.saveFailed(f.error)}
            </p>
          ) : null}
          <div className={boxGrid}>
            {(['studying', 'completed', 'out'] as const).map((status) =>
              status === 'studying' || f.lists[status].length ? (
                <CourseStatusList
                  key={status}
                  title={s[status]}
                  catalog={f.catalog}
                  courses={f.lists[status]}
                  statusOf={f.statusOf}
                  passed={f.passed}
                  moved={f.moved}
                  onChange={f.change}
                  empty={
                    <p className="py-3 text-sm text-muted">
                      {s.none}
                      <Link
                        to={`${paths.home}#tus-ramos`}
                        className="font-medium text-brand hover:underline"
                      >
                        {s.home}
                      </Link>
                      .
                    </p>
                  }
                />
              ) : null,
            )}
          </div>
        </>
      ) : f.error ? (
        <div className="mt-6">
          <ErrorWithRetry error={f.error} onRetry={f.retry} />
        </div>
      ) : (
        <div aria-busy="true">
          <Skeleton className="mt-6 h-48" />
        </div>
      )}
    </div>
  );
}
