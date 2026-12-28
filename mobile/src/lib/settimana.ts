// La semaine en cours, vue par le cœur : ce qu'Oggi sait déjà (meteo, réponses,
// ma réponse encore sur le téléphone, la phrase écrite à deux) devient les fils
// et l'ourlet du cœur tissé. Les règles des fils et leur dessin sont dans filo.ts.
import type { CoupleState, HeartDTO, TodayDTO } from '../api/types';
import { questionSteps, type } from '../theme/type';
import { addDays, daysBetween } from './dates';
import {
  EDGE_OFFSET,
  isThrough,
  LINEN,
  THREAD_LENGTH,
  threadOf,
  weaveOf,
  type Evening,
  type HeartDay,
  type Side,
  type Thread,
  type Weave,
} from './filo';
import { MOOD_LABEL } from './moods';

export type Role = CoupleState['me']['role'];

type Week = Pick<TodayDTO, 'day' | 'week' | 'mood' | 'mine' | 'partner' | 'couple' | 'sentence'>;

/** Whose side I am on: the partner who opened the space is on the left. */
export const mySide = (role: Role): Side => (role === 'CREATOR' ? 'left' : 'right');

/** The first day of the two of them: nothing was missed before it. */
export const firstDay = (t: Pick<TodayDTO, 'day' | 'couple'>): string =>
  addDays(t.day, 1 - t.couple.daysTogether);

/** `queued`: my answer is on this phone, waiting for the network. */
export function heartDays(t: Week, role: Role, queued: boolean): HeartDay[] {
  return t.week.map((w) => {
    const met = t.mood?.week.find((m) => m.day === w.day);
    const tonight = w.day === t.day;
    const mine: Evening = {
      mood: (tonight ? t.mood?.mine : met?.mine) ?? null,
      crossed: w.mine || (tonight && (queued || !!t.mine)),
    };
    const partner: Evening = {
      mood: (tonight ? t.mood?.partner : met?.partner) ?? null,
      crossed: w.partner || (tonight && t.partner.hasAnswered),
    };
    return role === 'CREATOR'
      ? { day: w.day, left: mine, right: partner }
      : { day: w.day, left: partner, right: mine };
  });
}

/** `read`: the sentence of the week was opened on this phone; it is what sews the hem. */
export function todayWeave(t: Week, role: Role, queued: boolean, read = true): Weave {
  return weaveOf(heartDays(t, role, queued), t.day, firstDay(t), read && !!t.sentence?.whole);
}

/** This week's heart as the evening knows it, told as those of the collection are. */
export function thisWeek(t: Week, role: Role, queued: boolean): HeartDTO {
  return {
    week: t.week[0]!.day,
    days: heartDays(t, role, queued),
    hem: !!t.sentence?.whole,
  };
}

// ── Chaque fil ne traverse qu'une fois sous les yeux ───────────────────────

const SIDES = ['left', 'right'] as const;

export const threadKey = (side: Side, index: number) => `${side}${index}`;
const HEM_KEY = 'hem';

/** The threads that have crossed and the hem, to remember them as shown. */
export function shownKeys(weave: Weave): string[] {
  const threads = SIDES.flatMap((side) =>
    weave[side].flatMap((t, i) => (t.state === 'passed' ? [threadKey(side, i)] : [])),
  );
  return weave.hem ? [...threads, HEM_KEY] : threads;
}

/** The heart as this phone last showed it: what is new since then waits at the edge. */
export function heldBack(weave: Weave, seen: ReadonlySet<string>): Weave {
  if (shownKeys(weave).every((k) => seen.has(k))) return weave;
  const hold = (side: Side) =>
    weave[side].map((t, i): Thread => {
      if (t.state !== 'passed' || seen.has(threadKey(side, i))) return t;
      return t.color === LINEN
        ? { state: 'next', color: null }
        : { state: 'waiting', color: t.color };
    });
  return { left: hold('left'), right: hold('right'), hem: weave.hem && seen.has(HEM_KEY) };
}

/** What was shown, without that evening: its two threads will cross again, together. */
export function withoutEvening(keys: readonly string[], day: string): string[] {
  const index = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  const tonight = SIDES.map((side) => threadKey(side, index));
  return keys.filter((k) => !tonight.includes(k));
}

/** Sunday's two threads are through: the heart of the week is finished. */
export const isWoven = (weave: Weave) => SIDES.every((side) => isThrough(weave[side][6]));

/** A thread on its way: `from` and `to` are what is hidden of it (filo.ts). */
export interface Crossing {
  side: Side;
  index: number;
  color: string;
  from: number;
  to: number;
}

const hidden = (t: Thread | undefined) =>
  isThrough(t) ? 0 : t?.state === 'waiting' ? EDGE_OFFSET : THREAD_LENGTH;

/** The threads that moved forward from one heart to the next, evening by evening. */
export function crossingsBetween(was: Weave, now: Weave): Crossing[] {
  return now.left.flatMap((_, index) =>
    SIDES.flatMap((side): Crossing[] => {
      const t = now[side][index]!;
      const from = hidden(was[side][index]);
      const to = hidden(t);
      // An evening missed does not make a show of it: its thread is simply there.
      if (!t.color || t.state === 'missed' || to >= from) return [];
      return [{ side, index, color: t.color, from, to }];
    }),
  );
}

/**
 * How wide the heart is on Oggi, `height` being what the phone leaves to the
 * app: the question and its button stay on the first screen.
 */
export function homeHeartWidth(width: number, height: number): number {
  const room = 84 + (height - 640) * 0.625;
  return Math.round(Math.max(84, Math.min(room, width * 0.44, 210)));
}

/** The air around the evening on Oggi, less of it on a small phone: same reason. */
export function homeSpacing(
  width: number,
  height: number,
): { top: number; gap: number; tight: boolean } {
  if (width < 350 || height < 680) return { top: 8, gap: 11, tight: true };
  return height < 760 ? { top: 8, gap: 14, tight: false } : { top: 16, gap: 18, tight: false };
}

/** A letter of Cormorant, in parts of its size: measured on forty first names, at its widest. */
const LETTER = 0.45;

/** « Buonasera, Annamaria » on one line of `room` points; two names, on two lines. */
export function greetingSize(text: string, room: number) {
  return (
    [type.page, type.title].find((t) => text.length * LETTER * t.fontSize <= room) ?? type.card
  );
}

/** Smaller for a long question, and once more where the room is `tight`. */
export function questionSize(text: string, tight: boolean) {
  const long = text.length > 84 ? 2 : text.length > 58 ? 1 : 0;
  return questionSteps[tight ? long + 1 : long]!;
}

/** While I write: the keyboard has taken half of the page, whatever the phone. */
export const writingSize = (text: string) => questionSteps[text.length > 84 ? 3 : 2]!;

// ── Lu à voix haute ────────────────────────────────────────────────────────

const DAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];

/** « Giulia, meteo sereno; Marco, nessuna risposta »: never what was answered. */
export function daySaid(
  d: HeartDay,
  today: string,
  first: string,
  names: Record<Side, string>,
): string {
  const said = (e: Evening): string => {
    const { state } = threadOf({ day: d.day, ...e }, today, first);
    if (state === 'passed')
      return e.mood ? `meteo ${MOOD_LABEL[e.mood].toLowerCase()}` : 'risposta data';
    return state === 'missed' ? 'nessuna risposta' : 'risposta da scrivere';
  };
  return SIDES.map((side) => `${names[side]}, ${said(d[side])}`).join('; ');
}

/** What the colours of the week say, evening by evening until today, then its hem. */
export function heartSaid(
  days: readonly HeartDay[],
  today: string,
  first: string,
  names: Record<Side, string>,
  hem = false,
): string {
  const evenings = days.flatMap((d, i) =>
    d.day > today || d.day < first
      ? []
      : [`${d.day === today ? 'Oggi' : DAYS[i]}: ${daySaid(d, today, first, names)}.`],
  );
  return [...evenings, ...(hem ? ["L'orlo è cucito: la vostra frase è intera."] : [])].join(' ');
}

// ── Il cuore da scoprire ───────────────────────────────────────────────────

/** Monday, Tuesday and Wednesday of the week that follows. */
const ANNOUNCED_DAYS = 9;

/**
 * The finished heart to announce on Oggi (its Monday): this week's on Sunday,
 * once its answers are open here (`opened`), then last week's for a few days.
 */
export function readyHeart(
  t: Pick<TodayDTO, 'day' | 'week' | 'lastHeart'>,
  opened: boolean,
): string | null {
  const [monday, sunday] = [t.week[0], t.week[6]];
  if (monday && sunday?.day === t.day && sunday.mine && sunday.partner && opened) return monday.day;
  const { lastHeart } = t;
  return lastHeart && daysBetween(lastHeart, t.day) <= ANNOUNCED_DAYS ? lastHeart : null;
}
