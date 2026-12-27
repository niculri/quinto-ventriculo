// «Servidores»: how the site runs on AWS in the last day, week or month.
import { useState } from 'react';
import type { ServerRange } from '@qv/schema';
import { ErrorWithRetry } from '../../../../shared/ui/Notice';
import { useServers } from '../../hooks/useServers';
import { Group } from '../dashboard/Group';
import { RangeSwitch } from '../dashboard/RangeSwitch';
import {
  ApiAreasPanel,
  ApiPanel,
  DatabasePanel,
  MachinePanel,
  SitePanel,
  StatePanel,
} from './ServersPanels';
import { serversGroupStrings as s } from './strings/ServersGroup.strings';

export function ServersGroup() {
  const [range, setRange] = useState<ServerRange>('day');
  const servers = useServers(range);
  const report = servers.data ?? null;
  return (
    <Group
      title={s.title}
      aside={<RangeSwitch label={s.range} value={range} options={s.ranges} onChange={setRange} />}
    >
      {servers.isError ? (
        <ErrorWithRetry error={servers.error} onRetry={() => void servers.refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <StatePanel report={report} />
          <SitePanel report={report} />
          <ApiPanel report={report} />
          <MachinePanel report={report} />
          <DatabasePanel report={report} />
          <div className="xl:col-span-2">
            <ApiAreasPanel report={report} />
          </div>
        </div>
      )}
    </Group>
  );
}
