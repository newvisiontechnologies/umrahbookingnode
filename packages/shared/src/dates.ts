/** Date helpers that work on calendar days (YYYY-MM-DD), in UTC, so time zones never shift a night. */

export type DateLike = string | Date;

export function toDay(d: DateLike): string {
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid date: ${String(d)}`);
  return date.toISOString().slice(0, 10);
}

export function addDays(d: DateLike, days: number): string {
  const date = new Date(`${toDay(d)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: DateLike, b: DateLike): number {
  const ms = Date.parse(`${toDay(b)}T00:00:00Z`) - Date.parse(`${toDay(a)}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** Every night of a stay: the dates from check-in up to the day before check-out. */
export function nightsOf(checkIn: DateLike, nights: number): string[] {
  return Array.from({ length: nights }, (_, i) => addDays(checkIn, i));
}

/** True when day is within [from, to], both inclusive. */
export function inRange(day: DateLike, from: DateLike, to: DateLike): boolean {
  const d = toDay(day);
  return d >= toDay(from) && d <= toDay(to);
}
