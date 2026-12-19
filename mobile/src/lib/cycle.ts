// Ciclo : les dates restent sur le téléphone (lock/… et storage), seul le
// partage — choisi — les envoie au serveur. Même règle de calcul que le
// serveur (frontend/src/lib/server/noidue/cycle-math.ts).
import { addDays, daysBetween } from './dates';

export const CYCLE_MIN = 21;
export const CYCLE_MAX = 40;
export const CYCLE_DEFAULT = 28;

export interface CycleData {
  lastStart: string;
  length: number;
}

/** First start on or after `today`, rolling `lastStart` forward by `length`. */
export function nextStart(lastStart: string, length: number, today: string): string {
  const behind = daysBetween(lastStart, today);
  if (behind <= 0) return lastStart;
  return addDays(lastStart, Math.ceil(behind / length) * length);
}

/** « tra 7 giorni », « domani », « oggi ». */
export function inDays(days: number): string {
  if (days <= 0) return 'oggi';
  if (days === 1) return 'domani';
  return `tra ${days} giorni`;
}

export function isValidCycle(c: CycleData, today: string): boolean {
  return (
    Number.isInteger(c.length) &&
    c.length >= CYCLE_MIN &&
    c.length <= CYCLE_MAX &&
    c.lastStart <= today &&
    daysBetween(c.lastStart, today) <= 366
  );
}

/** The most recent start on or before `today`: an old entry rolled forward, what sharing sends. */
export function latestStart(c: CycleData, today: string): string {
  const next = nextStart(c.lastStart, c.length, today);
  return next > today ? addDays(next, -c.length) : next;
}

/**
 * What « Condividi » sends. `today` is the couple's day (the server checks the
 * start against it), not the phone's: a phone a time zone ahead would send a
 * start the server still sees as tomorrow.
 */
export function shareBody(c: CycleData, today: string) {
  return { lastStart: latestStart(c, today), length: c.length, consent: true as const };
}
