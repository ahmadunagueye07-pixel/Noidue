// Dates du couple : tout « jour » Noidue est une date calendaire dans le
// fuseau du couple (Europe/Rome par défaut), jamais le jour UTC.

function parts(now: Date, timeZone: string): Record<string, string> {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
}

/** `YYYY-MM-DD` of `now` in `timeZone`. */
export function coupleDay(now: Date, timeZone: string): string {
  const p = parts(now, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

/** `HH:MM` (24 h) of `now` in `timeZone`. */
export function localTime(now: Date, timeZone: string): string {
  const p = parts(now, timeZone);
  return `${p.hour}:${p.minute}`;
}

/** The instant when the clocks of `timeZone` show `hhmm` on `day`. */
export function instantAt(day: string, hhmm: string, timeZone: string): Date {
  const wanted = Date.parse(`${day}T${hhmm}:00Z`);
  let at = wanted;
  // Twice: on the night when the clocks change, the first correction can land
  // on the other side of the change.
  for (let i = 0; i < 2; i++) {
    const now = new Date(at);
    const shown = Date.parse(`${coupleDay(now, timeZone)}T${localTime(now, timeZone)}:00Z`);
    at += wanted - shown;
  }
  return new Date(at);
}

/** Calendar day before `day` (`YYYY-MM-DD`). */
export function previousDay(day: string): string {
  return addDays(day, -1);
}

/** Calendar arithmetic on `YYYY-MM-DD`, timezone-free. */
export function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** The same day `n` months later, or the last one of a shorter month. */
export function addMonths(day: string, n: number): string {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0, 12)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last), 12)).toISOString().slice(0, 10);
}

/** Monday of the week of `day`. */
export function weekStart(day: string): string {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
}

/** Whole days from `from` to `to` (both `YYYY-MM-DD`). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** True if `timeZone` is an IANA zone the runtime knows. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** True for a real calendar date written `YYYY-MM-DD` (2027-02-30 is false). */
export function isCalendarDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
