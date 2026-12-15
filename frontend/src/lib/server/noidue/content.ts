// Contenu versionné de Noidue (questions, ciels). Vit dans `frontend/content/`
// pour que l'ajout de contenu ne demande aucune mise à jour de l'app mobile.
import questionsJson from '../../../../content/questions.it.json';
import cieliJson from '../../../../content/cieli.it.json';

export const MOODS = ['SERENO', 'FELICE', 'STANCO', 'PIOVOSO', 'TEMPESTOSO'] as const;
export type Mood = (typeof MOODS)[number];
export const LOW_MOODS: readonly Mood[] = ['STANCO', 'PIOVOSO', 'TEMPESTOSO'];

export function isMood(v: unknown): v is Mood {
  return typeof v === 'string' && (MOODS as readonly string[]).includes(v);
}

export interface Question {
  id: string;
  numero: number;
  tema: string;
  registro: string;
  ordine: number;
  livello: number;
  testo: string;
  daRivedere: boolean;
}

export interface Sky {
  testo: string;
  icona: string;
}

const QUESTIONS: Question[] = [...(questionsJson as Question[])].sort(
  (a, b) => a.ordine - b.ordine,
);
const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));
const SKIES = (cieliJson as { cieli: Record<string, Sky> }).cieli;

export function getQuestions(): Question[] {
  return QUESTIONS;
}

export function getQuestion(id: string): Question | undefined {
  return BY_ID.get(id);
}

/** Combined sky of two moods; order does not matter. */
export function combineSky(a: Mood, b: Mood): Sky {
  const key = [a, b].sort().join('|');
  const sky = SKIES[key];
  if (!sky) throw new Error(`missing sky for ${key}`);
  return sky;
}
