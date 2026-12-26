// Calcul du prochain début de cycle, sans base de données (utilisé par
// couple.ts pour l'état du couple et par cycle.ts pour le partage).
import { addDays, daysBetween } from './day';

export const CYCLE_MIN = 21;
export const CYCLE_MAX = 40;

/** First start on or after `today`, rolling `lastStart` forward by `length`. */
export function nextCycleStart(lastStart: string, length: number, today: string): string {
  const behind = daysBetween(lastStart, today);
  if (behind <= 0) return lastStart;
  return addDays(lastStart, Math.ceil(behind / length) * length);
}
