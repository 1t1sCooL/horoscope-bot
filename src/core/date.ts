/**
 * Текущая дата в заданной таймзоне в формате YYYY-MM-DD.
 * Локаль en-CA даёт ISO-подобный формат YYYY-MM-DD.
 */
export function todayInTz(tz: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Текущий час (0–23) в заданной таймзоне. */
export function hourInTz(tz: string, now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '0';
  return Number(hour);
}
