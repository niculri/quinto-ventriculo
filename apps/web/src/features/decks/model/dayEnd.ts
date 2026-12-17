// When the student's study day ends: the hours to choose from and the name of their own time zone.
export const DAY_END_HOURS: readonly string[] = Array.from({ length: 24 }, (_, h) => String(h));

/** «hora de Chile» for America/Santiago; the zone itself where the browser has no name for it. */
export function zoneName(zone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('es-CL', {
      timeZone: zone,
      timeZoneName: 'longGeneric',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? zone;
  } catch {
    return zone;
  }
}
