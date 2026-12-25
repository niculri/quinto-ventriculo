// What the student read of the announcements, through the API: their own row, moved forward only by mark_news_seen().
import type { StudentDataClient } from '../../../../shared/lib/studentData';
import type { NewsRepository } from './port';

const iso = (t: string) => new Date(t).toISOString();

export function remoteNewsRepository(client: StudentDataClient): NewsRepository {
  return {
    async seenUntil() {
      const r = await client.rows('read_news_seen', {});
      if (r.error) throw new Error(`No se pudo leer qué novedades viste: ${r.error.message}`);
      const row = r.data[0];
      return row ? iso(row.seen_until) : null;
    },
    async markSeen(until) {
      const r = await client.call('mark_news_seen', { until });
      if (r.error) throw new Error(`No se pudo guardar qué novedades viste: ${r.error.message}`);
      return iso(r.data);
    },
  };
}
