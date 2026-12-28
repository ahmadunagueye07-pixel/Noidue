// Nombres, prix, jours et heures de l'administration, comme on les écrit en
// français et en italien. Les heures sont celles des couples : Rome.
import { addDays, coupleDay, localTime } from '@/lib/server/noidue/day';
import type { Lang } from './alert-texts';

/** What is not measured: the page says why beside it, and never invents. */
export const NONE = '—';

export interface Ratio {
  n: number;
  of: number;
}

const ROME = 'Europe/Rome';
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** Rounded, but « 100 % » and « 0 % » are only said when they are true. */
function percentOf({ n, of }: Ratio, digits: number): number {
  const step = 10 ** digits;
  const rounded = Math.round((n / of) * 100 * step) / step;
  if (rounded >= 100 && n < of) return 100 - 1 / step;
  return rounded === 0 && n > 0 ? 1 / step : rounded;
}

export function formats(lang: Lang) {
  const fr = lang === 'fr';
  const locale = fr ? 'fr-FR' : 'it-IT';
  const number = (digits: number) => {
    const f = new Intl.NumberFormat(locale, {
      useGrouping: 'always',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    return (v: number) => f.format(v);
  };
  const [n, one, two] = [number(0), number(1), number(2)];
  const outOf = (some: string, of: number) => `${some} ${fr ? 'sur' : 'su'} ${n(of)}`;
  const date = (day: string, year: boolean) =>
    new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      ...(year ? { year: 'numeric' as const } : {}),
      timeZone: 'UTC',
    })
      .format(noon(day))
      .replace(/^1 /, fr ? '1er ' : '1º ');

  const time = (at: Date) => localTime(at, ROME);
  /** « 14 févr. », and « 14 févr. 2027 » when `today` is not in 2027. */
  const near = (day: string, today: string) => date(day, day.slice(0, 4) !== today.slice(0, 4));
  /** « il 14 », « l'8 », « l'11 »: Italian listens to the number. */
  const the = (day: string, before: string, vowel: string) =>
    /^(8|11) /.test(day) ? `${vowel}${day}` : `${before} ${day}`;
  /** Which of today, yesterday or an older day `at` was. */
  const ago = (at: Date, now: Date) => {
    const [day, today] = [coupleDay(at, ROME), coupleDay(now, ROME)];
    if (day === today) return { near: 'today' as const };
    if (day === addDays(today, -1)) return { near: 'yesterday' as const };
    return { near: null, day: near(day, today) };
  };

  return {
    n,
    /** One decimal: « 8,4 ». */
    one,
    /** « +214 », « −3 ». */
    change: (v: number) => `${v < 0 ? '−' : '+'}${n(Math.abs(v))}`,
    share: ({ n: some, of }: Ratio) => outOf(n(some), of),
    /** « 8,4 sur 12 ». */
    outOf,
    percent: (r: Ratio, digits = 0) => {
      if (r.of === 0) return NONE;
      const v = percentOf(r, digits);
      return `${Number.isInteger(v) ? n(v) : number(digits)(v)}${fr ? '\u202F%' : '%'}`;
    },
    /** Cents, to the cent: « 7,99 € ». */
    price: (cents: number) => `${two(cents / 100)}\u00A0€`,
    /** Cents, in whole euros: « 5 458 € ». */
    euros: (cents: number) => `${n(cents / 100)}\u00A0€`,

    /** « 14 févr. 2027 ». */
    day: (day: string) => date(day, true),
    near,
    ago,
    until: (day: string) => (fr ? `jusqu'au ${day}` : the(day, 'fino al', "fino all'")),
    on: (day: string) => (fr ? `le ${day}` : the(day, 'il', "l'")),
    time,
    /** « 14/12 · 19:58 ». */
    stamp: (at: Date) => {
      const [, month, day] = coupleDay(at, ROME).split('-');
      return `${day}/${month} · ${time(at)}`;
    },
    when: (at: Date, now: Date) => {
      const was = ago(at, now);
      const hour = `${fr ? 'à' : 'alle'} ${time(at)}`;
      if (was.near === 'today') return `${fr ? "aujourd'hui" : 'oggi'} ${hour}`;
      if (was.near === 'yesterday') return `${fr ? 'hier' : 'ieri'} ${hour}`;
      return `${fr ? `le ${was.day}` : the(was.day, 'il', "l'")} ${hour}`;
    },
    since: (at: Date, now: Date) => {
      const was = ago(at, now);
      if (was.near === 'today') return `${fr ? 'depuis' : 'dalle'} ${time(at)}`;
      if (was.near === 'yesterday')
        return fr ? `depuis hier à ${time(at)}` : `da ieri alle ${time(at)}`;
      return fr ? `depuis le ${was.day}` : the(was.day, 'dal', "dall'");
    },
  };
}

export type Formats = ReturnType<typeof formats>;
