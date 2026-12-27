// « I vostri cuori » : la collection, mois par mois, et la soirée qui revient
// quand on touche un fil. Pur : les écrans rendent, les règles sont ici.
import type { ArchiveItem, BulletinDTO, HeartDTO, HeartsDTO } from '../api/types';
import { addDays, formatItalianDate, MESI } from './dates';
import { heartFinished, threadOf, type Evening, type HeartDay, type Side } from './filo';
import { MOOD_LABEL } from './moods';
import { pastEvening } from './reactions';
import { daySaid } from './settimana';

const SIDES = ['left', 'right'] as const;

const monthOf = (day: string) => MESI[Number(day.slice(5, 7)) - 1]!;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** « Dall'11 al 17 gennaio », « Dal 26 ottobre al 1° novembre ». */
export function weekRange(week: string): string {
  const end = addDays(week, 6);
  // « otto » and « undici » begin with a vowel; the first of a month is « il primo ».
  const on = (preposition: 'dal' | 'al', day: string) => {
    const d = Number(day.slice(8));
    if (d === 8 || d === 11) return `${preposition}l'${d}`;
    return `${preposition} ${d === 1 ? '1°' : d}`;
  };
  const month = monthOf(week) === monthOf(end) ? '' : ` ${monthOf(week)}`;
  return capital(`${on('dal', week)}${month} ${on('al', end)} ${monthOf(end)}`);
}

/** This week's as the evening knows it (`now`), in the place of the one read a while ago. */
export const withThisWeek = (hearts: readonly HeartDTO[], now: HeartDTO | null): HeartDTO[] =>
  hearts.map((h) => (now && h.week === now.week ? now : h));

/** The same threads, in the same colours, and the same hem. */
export function sameHeart(
  a: Pick<HeartDTO, 'days' | 'hem'>,
  b: Pick<HeartDTO, 'days' | 'hem'>,
): boolean {
  const same = (x: Evening, y: Evening | undefined) =>
    x.crossed === y?.crossed && x.mood === y.mood;
  return a.hem === b.hem && a.days.every((d, i) => SIDES.every((s) => same(d[s], b.days[i]?.[s])));
}

const withYear = (day: string, today: string) =>
  `${monthOf(day)}${day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`}`;

/** The hearts by month, each in the month where most of its week is. */
export function monthsOf(
  hearts: readonly HeartDTO[],
  today: string,
): { label: string; hearts: HeartDTO[] }[] {
  const months = new Map<string, HeartDTO[]>();
  for (const h of hearts) {
    const label = capital(withYear(addDays(h.week, 3), today));
    months.set(label, [...(months.get(label) ?? []), h]);
  }
  return [...months].map(([label, list]) => ({ label, hearts: list }));
}

export function collectionLine(c: Pick<HeartsDTO, 'first' | 'total' | 'today'>): string {
  return c.total > 1
    ? `Uno per settimana, da ${withYear(c.first, c.today)}.`
    : 'Il primo si tesse questa settimana.';
}

/** A poster as soon as a heart is finished: of all of them, only this week's may not be. */
export function hasPoster(c: Pick<HeartsDTO, 'today' | 'items'>): boolean {
  return c.items.slice(0, 2).some((h) => heartFinished(h.days, c.today));
}

/** This week's hem waits until its sentence was read on this phone (`read`). */
export const hemShown = (h: HeartDTO, today: string, read: boolean): boolean =>
  h.hem && (read || today >= addDays(h.week, 7));

/** An evening brought back by its thread. */
export interface EveningView {
  title: string;
  weather: string | null;
  question: string | null;
  /** The partner on the left of the heart first, on both phones. */
  answers: { name: string; text: string }[];
  note: string | null;
  /** Tonight's: it opens in Domanda, and only there. */
  tonight: boolean;
}

export function eveningView(
  d: HeartDay,
  item: ArchiveItem | undefined,
  { today, names, mine }: { today: string; names: Record<Side, string>; mine: Side },
): EveningView {
  const weather = SIDES.flatMap((side) => {
    const { mood } = d[side];
    return mood ? [`${names[side]}: ${MOOD_LABEL[mood].toLowerCase()}`] : [];
  });
  const view = { title: formatItalianDate(d.day), weather: weather.join(' · ') || null };
  if (d.day >= today)
    return {
      ...view,
      question: null,
      answers: [],
      note: 'La serata di oggi si legge in Domanda.',
      tonight: true,
    };
  if (!item)
    return {
      ...view,
      question: null,
      answers: [],
      note: "Quella sera non c'era una domanda.",
      tonight: false,
    };
  const { left, foot } = pastEvening(item);
  const answers = SIDES.flatMap((side) => {
    const text = side === mine ? item.mine : item.partner;
    return text ? [{ name: names[side], text }] : [];
  });
  return {
    ...view,
    question: item.testo,
    answers,
    note: left === 'both' ? null : foot,
    tonight: false,
  };
}

// ── Les sept jours sous le cœur ────────────────────────────────────────────

export interface DayButton {
  day: string;
  letter: string;
  /** The colour of each thread, left then right; null while there is none. */
  dots: (string | null)[];
  /** From the first evening of the two of them until tonight. */
  open: boolean;
  /** For a screen reader. */
  said: string;
}

const LETTERS = 'LMMGVSD';

export function dayButtons(
  days: readonly HeartDay[],
  today: string,
  first: string,
  names: Record<Side, string>,
): DayButton[] {
  return days.map((d, i) => {
    const open = d.day >= first && d.day <= today;
    const date = formatItalianDate(d.day);
    return {
      day: d.day,
      letter: LETTERS[i] ?? '',
      dots: SIDES.map((side) => threadOf({ day: d.day, ...d[side] }, today, first).color),
      open,
      said: open ? `${date}: ${daySaid(d, today, first, names)}` : date,
    };
  });
}

// ── Il bollettino della domenica ───────────────────────────────────────────

/** The forecast and the gesture, for as long as the server keeps them. */
export function bulletinLines(b: BulletinDTO, week: string, today: string): string[] {
  const when = today === addDays(week, 6) ? 'domani' : 'questi giorni';
  return [
    b.forecast ? [`Previsioni: ${b.forecast}.`] : [],
    b.gesture ? [`Un gesto per ${when}: ${b.gesture}.`] : [],
  ].flat();
}

/** The last heart to be finished, until the next one is: the one to keep now. */
export const isLatest = (week: string, today: string): boolean => today < addDays(week, 14);
