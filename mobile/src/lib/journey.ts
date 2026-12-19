// Il vostro percorso (maquette 03 Oggi, états « percorso aperto » et
// « percorso completato ») : ce que la carte et la feuille affichent.
import type { JourneyDTO } from '../api/types';
import { MESI } from './dates';

export const JOURNEY_PHRASE_MAX = 200;

export type StepState = 'done' | 'tonight' | 'todo';

export interface JourneyView {
  dayLabel: string;
  dots: StepState[];
  todayLabel: string;
  todayText: string;
  rows: { n: number; t: string; d: string; state: StepState }[];
  /** Tonight's step is not marked yet. */
  canMark: boolean;
  /** Tonight is the riepilogo: the couple may keep one sentence. */
  lastEvening: boolean;
  /** The riepilogo is done: the week's recap is ready. */
  recap: { line: string; phrase: string | null } | null;
  next: { date: string; title: string; why: string | null };
}

function dayMonth(day: string): string {
  const [, m, d] = day.split('-').map(Number);
  return `${d} ${MESI[(m ?? 1) - 1]}`;
}

export function journeyView(j: JourneyDTO): JourneyView {
  const last = j.steps.length - 1;
  const done = new Set(j.doneDays);
  const complete = done.has(last);
  const tonightDone = done.has(j.dayIndex);
  const evenings = done.size;
  const state = (i: number): StepState =>
    done.has(i) ? 'done' : i === j.dayIndex && !complete ? 'tonight' : 'todo';
  const tomorrow = j.steps[Math.min(j.dayIndex + 1, last)]!;
  return {
    dayLabel: complete ? 'completato' : `giorno ${j.dayIndex + 1} di ${j.steps.length}`,
    dots: j.steps.map((_, i) => state(i)),
    todayLabel: complete
      ? 'Il vostro riepilogo è pronto'
      : tonightDone
        ? 'Fatta. Domani sera'
        : 'La tappa di stasera',
    todayText: complete
      ? `${evenings} sere su ${j.steps.length}, insieme. Rileggetelo prima di cominciare ${j.next.title}.`
      : tonightDone
        ? tomorrow.d
        : j.steps[j.dayIndex]!.d,
    rows: j.steps.map((s, i) => ({ n: i + 1, t: s.t, d: s.d, state: state(i) })),
    canMark: !tonightDone,
    lastEvening: j.dayIndex === last,
    recap: complete
      ? { line: `${evenings} sere su ${j.steps.length}, insieme.`, phrase: j.phrase }
      : null,
    next: {
      date: dayMonth(j.next.startDay),
      title: j.next.title,
      why: j.next.fromProject ? 'Lo abbiamo scelto pensando ai vostri progetti.' : null,
    },
  };
}
