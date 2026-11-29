// «Pedidos al Worker» of «Uso»: the requests of the last 30 UTC days against what Workers Paid includes in a month,
// so that the extra charge is seen coming.
import { WORKER_MONTHLY_REQUESTS } from '@qv/schema';
import type { UsageReport } from '@qv/schema';
import { card } from '../../../../shared/ui/styles';
import { workerRequestsStrings as s } from './strings/WorkerRequests.strings';

/** From here the month is shown as close to what the plan includes. */
const NEAR_LIMIT = 0.8;

export function WorkerRequests({ report }: { report: UsageReport }) {
  const days = report.workerRequests;
  const label = new Intl.DateTimeFormat('es-CL', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const total = days?.reduce((sum, d) => sum + d.requests, 0) ?? 0;
  const share = total / WORKER_MONTHLY_REQUESTS;
  return (
    <section aria-labelledby="usage-worker-requests" className="mt-8">
      <h3 id="usage-worker-requests" className="text-lg font-semibold">
        {s.title}
      </h3>
      <p className="mt-1 text-sm text-muted">{s.help(WORKER_MONTHLY_REQUESTS)}</p>
      {days === null ? (
        <p className="mt-3 text-sm text-muted">{s.unavailable}</p>
      ) : (
        <>
          <p
            className={`mt-3 text-sm tabular-nums ${share >= NEAR_LIMIT ? 'font-semibold text-[#c2410c] dark:text-[#f0875a]' : ''}`}
          >
            {s.total(total, WORKER_MONTHLY_REQUESTS, share)}
          </p>
          <table className={`${card} mt-3 w-full overflow-hidden text-sm`}>
            <caption className="sr-only">{s.title}</caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted">
                <th scope="col" className="px-4 py-2 text-left font-medium sm:px-5">
                  {s.day}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium sm:px-5">
                  {s.requests}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {days.toReversed().map((d, i) => (
                <tr key={d.day}>
                  <th scope="row" className="px-4 py-2 text-left font-normal sm:px-5">
                    {i === 0 ? s.today : label.format(new Date(`${d.day}T12:00:00Z`))}
                  </th>
                  <td className="px-4 py-2 text-right tabular-nums sm:px-5">
                    {d.requests.toLocaleString('es-CL')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
