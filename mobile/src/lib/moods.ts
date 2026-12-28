// Les cinq météos : libellés italiens et météos « basses » (pur, sans module natif).
import type { Mood } from '../api/types';

export const MOOD_LABEL: Record<Mood, string> = {
  SERENO: 'Sereno',
  FELICE: 'Felice',
  STANCO: 'Stanco',
  PIOVOSO: 'Piovoso',
  TEMPESTOSO: 'Tempestoso',
};

export const LOW_MOODS: readonly Mood[] = ['STANCO', 'PIOVOSO', 'TEMPESTOSO'];

export function isLow(m: Mood | null | undefined): boolean {
  return !!m && LOW_MOODS.includes(m);
}
