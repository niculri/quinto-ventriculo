// The usage recorder of the signed-in site: on only with the privacy policy in force accepted and outside the admin
// mode; it records each page seen (its route, without the query nor the fragment).
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAccount } from '../../features/account/hooks/useAccount';
import { acceptedNow } from '../../features/account/model/accepted';
import { ActivityRecorder } from '../../features/usage/api/ActivityRecorder';
import { browserEnvironment } from '../../features/usage/api/browserEnvironment';
import { ActivityRecorderContext, useActivityRepository } from '../../features/usage/api/context';
import { useFrictionWatch } from '../../features/usage/hooks/useFrictionWatch';

const PATH_MAX = 300;

export function ActivityProvider({
  pathname,
  adminMode,
  children,
}: {
  pathname: string;
  adminMode: boolean;
  children: ReactNode;
}) {
  const repository = useActivityRepository();
  const account = useAccount();
  const [recorder] = useState(() => new ActivityRecorder(repository, browserEnvironment()));
  const on = acceptedNow(account.data) && !adminMode;

  useEffect(() => {
    recorder.set(on);
    return () => {
      recorder.set(false);
    };
  }, [recorder, on]);

  useEffect(() => {
    if (on) recorder.push({ kind: 'page_view', path: pathname.slice(0, PATH_MAX) });
  }, [recorder, on, pathname]);

  useFrictionWatch(pathname, !adminMode);

  return <ActivityRecorderContext value={recorder}>{children}</ActivityRecorderContext>;
}
