// « Le vostre date » (cahier §7, §10, fonction 20) : l'anniversaire, les
// compleanni, les dates du couple et les fêtes du calendrier italien, triés
// par proximité. Calculs purs : Noi en fait la liste, Oggi ses trois tuiles.
import type { CoupleState } from '../api/types';
import { daysBetween, isCalendarDate, MESI } from './dates';
import type { FormResult } from './noi-forms';

export type DateKind = 'ANNIVERSARIO' | 'MIO_COMPLEANNO' | 'COMPLEANNO' | 'DATA' | 'FESTA';
export type FestaKey = 'SAN_VALENTINO' | 'FERRAGOSTO' | 'NATALE';
/** The picture of a date, the same in Noi and in Oggi's tiles. */
export type DateIcon = 'ANNIVERSARIO' | 'COMPLEANNO' | 'DATA' | FestaKey;

/** Le feste del calendario italiano (cahier §7), the same every year. */
export const FESTE: readonly { key: FestaKey; label: string; monthDay: string }[] = [
  { key: 'SAN_VALENTINO', label: 'San Valentino', monthDay: '02-14' },
  { key: 'FERRAGOSTO', label: 'Ferragosto', monthDay: '08-15' },
  { key: 'NATALE', label: 'Natale', monthDay: '12-25' },
];

/** A holiday takes one of Oggi's three places only this close. */
export const FESTA_HORIZON_DAYS = 30;
export const DATE_TITLE_MAX = 60;
/** The server's limit (couple-dates.ts, TOO_MANY_DATES beyond). */
export const DATES_MAX = 20;
const YEAR_MIN = 1900;
const YEARS_AHEAD = 10;

/** `MM-DD` that exists in a leap year (the 29th of February is celebrated on the 28th otherwise). */
export function isMonthDay(md: string): boolean {
  return /^\d{2}-\d{2}$/.test(md) && isCalendarDate(`2024-${md}`);
}

/**
 * Next time `MM-DD` comes, today included; the 29th of February on the 28th
 * of a common year. With `firstYear`, never before that year (a date to come).
 */
export function nextYearly(
  monthDay: string,
  today: string,
  firstYear?: number | null,
): { date: string; days: number } {
  const at = (y: number) =>
    isCalendarDate(`${y}-${monthDay}`) ? `${y}-${monthDay}` : `${y}-02-28`;
  let year = Math.max(Number(today.slice(0, 4)), firstYear ?? 0);
  let date = at(year);
  if (date < today) date = at(++year);
  return { date, days: daysBetween(today, date) };
}

/** '02-14' → '14 febbraio'; with the year → '14 febbraio 2019'. */
export function monthDayText(monthDay: string, year?: number | null): string {
  const [m, d] = monthDay.split('-').map(Number) as [number, number];
  return `${d} ${MESI[m - 1]}${year ? ` ${year}` : ''}`;
}

export interface DateRow {
  key: string;
  kind: DateKind;
  /** « Il vostro anniversario », « Compleanno di Marco », « Il primo bacio », « Natale ». */
  label: string;
  /** « 14 febbraio 2024 », « 7 marzo ». */
  when: string;
  days: number;
  icon: DateIcon;
  /** A date of the couple: its id, to edit it. */
  id?: string;
}

/** The anniversary, my birthday and our dates change; my partner's birthday and the holidays are only read. */
export function isEditable(row: Pick<DateRow, 'kind'>): boolean {
  return row.kind === 'ANNIVERSARIO' || row.kind === 'MIO_COMPLEANNO' || row.kind === 'DATA';
}

const ORDER: Record<DateKind, number> = {
  ANNIVERSARIO: 0,
  COMPLEANNO: 1,
  MIO_COMPLEANNO: 1,
  DATA: 2,
  FESTA: 3,
};

type DatesState = Pick<CoupleState, 'since'> &
  Partial<Pick<CoupleState, 'dates' | 'me' | 'partner'>>;

/** Every date that counts, nearest first (the same day: the couple's own before a holiday). */
export function dateRows(state: DatesState, today: string): DateRow[] {
  const rows: DateRow[] = [];
  const since = state.since;
  // The anniversary starts the day after « Insieme da » (that day is the start, not a year).
  if (since && isCalendarDate(since) && since < today) {
    rows.push({
      key: 'anniversario',
      kind: 'ANNIVERSARIO',
      label: 'Il vostro anniversario',
      when: monthDayText(since.slice(5), Number(since.slice(0, 4))),
      days: nextYearly(since.slice(5), today).days,
      icon: 'ANNIVERSARIO',
    });
  }
  const mine = state.me?.birthday;
  if (mine && isMonthDay(mine)) {
    rows.push({
      key: 'compleanno-mio',
      kind: 'MIO_COMPLEANNO',
      label: 'Il tuo compleanno',
      when: monthDayText(mine),
      days: nextYearly(mine, today).days,
      icon: 'COMPLEANNO',
    });
  }
  const theirs = state.partner?.birthday;
  if (theirs && isMonthDay(theirs)) {
    const name = state.partner?.firstName?.trim();
    rows.push({
      key: 'compleanno-partner',
      kind: 'COMPLEANNO',
      label: name ? `Compleanno di ${name}` : 'Il suo compleanno',
      when: monthDayText(theirs),
      days: nextYearly(theirs, today).days,
      icon: 'COMPLEANNO',
    });
  }
  for (const d of state.dates ?? []) {
    if (!isMonthDay(d.monthDay)) continue;
    rows.push({
      key: `data-${d.id}`,
      kind: 'DATA',
      label: d.title,
      when: monthDayText(d.monthDay, d.year),
      days: nextYearly(d.monthDay, today, d.year).days,
      icon: 'DATA',
      id: d.id,
    });
  }
  for (const f of FESTE) {
    rows.push({
      key: `festa-${f.key}`,
      kind: 'FESTA',
      label: f.label,
      when: monthDayText(f.monthDay),
      days: nextYearly(f.monthDay, today).days,
      icon: f.key,
    });
  }
  return rows.sort(
    (a, b) => a.days - b.days || ORDER[a.kind] - ORDER[b.kind] || a.label.localeCompare(b.label),
  );
}

/** The right side of a row: « Oggi », « Domani », « Tra 12 giorni ». */
export function daysText(days: number): string {
  if (days <= 0) return 'Oggi';
  if (days === 1) return 'Domani';
  return `Tra ${days} giorni`;
}

// ── Saisies ─────────────────────────────────────────────────────────────────

const DAY_MONTH = /^\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{4}))?\s*$/;

function readDayMonth(text: string): { monthDay: string; year: number | null } | null {
  const m = DAY_MONTH.exec(text);
  if (!m) return null;
  const monthDay = `${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  if (!isMonthDay(monthDay)) return null;
  const year = m[3] ? Number(m[3]) : null;
  if (year !== null && !isCalendarDate(`${year}-${monthDay}`)) return null;
  return { monthDay, year };
}

export const DATE_FORMAT_HINT = 'Scrivi la data così: 14/02, oppure 14/02/2019.';
export const DATE_YEAR_HINT = `L'anno va dal ${YEAR_MIN} a dieci anni da oggi.`;
export const TITLE_HINT = `Scrivi che cosa festeggiate (fino a ${DATE_TITLE_MAX} caratteri).`;

/** The add / edit sheet of a date of the couple: what the server expects. */
export function dateInput(
  titleText: string,
  dateText: string,
  today: string,
): FormResult<{ title: string; date: string }> {
  const title = titleText.replace(/\s+/g, ' ').trim();
  if (!title || title.length > DATE_TITLE_MAX) return { ok: false, error: TITLE_HINT };
  const d = readDayMonth(dateText);
  if (!d) return { ok: false, error: DATE_FORMAT_HINT };
  if (d.year !== null && (d.year < YEAR_MIN || d.year > Number(today.slice(0, 4)) + YEARS_AHEAD))
    return { ok: false, error: DATE_YEAR_HINT };
  return { ok: true, value: { title, date: d.year ? `${d.year}-${d.monthDay}` : d.monthDay } };
}

/** My birthday: day and month; a year typed out of habit is left on the phone. */
export function birthdayInput(text: string): FormResult<string> {
  const d = readDayMonth(text);
  return d
    ? { ok: true, value: d.monthDay }
    : { ok: false, error: 'Scrivi giorno e mese, così: 07/03.' };
}

/** '02-14' → '14/02'; with the year → '14/02/2019', to edit it in a text field. */
export function toDayMonthInput(monthDay: string, year?: number | null): string {
  const [m, d] = monthDay.split('-');
  return `${d}/${m}${year ? `/${year}` : ''}`;
}

/** Suggestions of the add sheet: a tap fills the title. */
export const DATE_IDEAS = [
  'Il primo appuntamento',
  'Il primo bacio',
  'Il primo viaggio insieme',
  'La prima casa insieme',
  'Il giorno del sì',
] as const;
