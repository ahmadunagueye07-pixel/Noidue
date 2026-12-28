// Dates en italien, sans dépendre de l'Intl du téléphone (Hermes est inégal).
const GIORNI = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
export const MESI = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];

function parts(day: string): { y: number; m: number; d: number; dow: number } {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return { y, m, d, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** '2026-12-12' → 'Sabato 12 dicembre'. */
export function formatItalianDate(day: string): string {
  const p = parts(day);
  return `${GIORNI[p.dow]} ${p.d} ${MESI[p.m - 1]}`;
}

/** '2026-12-12' → '12 dic'. */
export function shortItalianDate(day: string): string {
  const p = parts(day);
  return `${p.d} ${MESI[p.m - 1]!.slice(0, 3)}`;
}

/** Salut selon l'heure locale : la nuit reste « Buonasera ». Court : il tient avec le prénom. */
export function greeting(localHour: number): 'Buongiorno' | 'Ciao' | 'Buonasera' {
  if (localHour >= 18 || localHour < 5) return 'Buonasera';
  return localHour >= 13 ? 'Ciao' : 'Buongiorno';
}

/** '2026-08-07' → '7 agosto 2026'. */
export function longItalianDate(day: string): string {
  const p = parts(day);
  return `${p.d} ${MESI[p.m - 1]} ${p.y}`;
}

/**
 * « al 27 marzo », « dall'8 marzo », « del 1° dic » : a date, however written,
 * after its preposition. « Otto » and « undici » begin with a vowel, and the
 * first of a month is « il primo ».
 */
export function onDay(preposition: 'al' | 'dal' | 'del', date: string): string {
  if (/^(8|11)(?!\d)/.test(date)) return `${preposition}l'${date}`;
  return `${preposition} ${date.replace(/^1(?!\d)/, '1°')}`;
}

/** Calendar day of the phone, 'YYYY-MM-DD'. */
export function localDay(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Calendar arithmetic on 'YYYY-MM-DD', time-zone free. */
export function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** True for a real day written 'YYYY-MM-DD' (2027-02-30 is false). */
export function isCalendarDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** What people type: '14/02/2027', '14-2-2027', '14.02.27' → '2027-02-14'; else null. */
export function parseDateInput(s: string): string | null {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\s*$/.exec(s);
  if (!m) return null;
  const year = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const day = `${year}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return isCalendarDate(day) ? day : null;
}

/** '2027-02-14' → '14/02/2027', to edit a date in a text field. */
export function toDateInput(day: string): string {
  const [y, m, d] = day.split('-');
  return `${d}/${m}/${y}`;
}
