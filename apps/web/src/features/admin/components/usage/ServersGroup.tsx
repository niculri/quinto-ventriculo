// «Servidores»: how the site runs on AWS in the last day, week or month, with its own sticky toolbar that replaces
// the usage period bar when scrolling into the servers section.
import { useId, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { ServerRange } from '@qv/schema';
import { ErrorWithRetry } from '../../../../shared/ui/Notice';
import { button } from '../../../../shared/ui/styles';
import { useServers } from '../../hooks/useServers';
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
  const id = useId();
  const [range, setRange] = useState<ServerRange>('day');
  const servers = useServers(range);
  const report = servers.data ?? null;
  return (
    <section aria-labelledby={id} className="mt-8">
      <div className="sticky top-[calc(4rem+1px)] z-20 -mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-bg/95 px-4 py-2.5 backdrop-blur-md sm:-mx-5 sm:px-5 lg:-mx-8 lg:px-8">
        <h2 id={id} className="text-xs font-semibold tracking-wider text-muted uppercase">
          {s.title}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <RangeSwitch label={s.range} value={range} options={s.ranges} onChange={setRange} />
          <button
            type="button"
            className={`${button.base} ${button.small}`}
            onClick={() => {
              void servers.refetch();
            }}
            disabled={servers.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${servers.isFetching ? 'motion-safe:animate-spin' : ''}`}
              aria-hidden="true"
            />
            {s.refresh}
          </button>
        </div>
      </div>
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
    </section>
  );
}
