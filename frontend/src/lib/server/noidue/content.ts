// Contenu versionné de Noidue (questions, ciels). Vit dans `frontend/content/`
// pour que l'ajout de contenu ne demande aucune mise à jour de l'app mobile.
import questionsJson from '../../../../content/questions.it.json';
import progettiJson from '../../../../content/progetti.it.json';
import cieliJson from '../../../../content/cieli.it.json';
import type { JourneyTheme } from './journey-content';
import type { ProjectType } from './types';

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
  /** Weekly journeys this question goes with. */
  percorsi: JourneyTheme[];
  /** Days of the year (« MM-DD ») a seasonal question is kept for. */
  periodo?: { da: string; a: string };
}

export interface Sky {
  testo: string;
  icona: string;
}

const QUESTIONS: Question[] = [...(questionsJson as Question[])].sort(
  (a, b) => a.ordine - b.ordine,
);
/**
 * « Ne parliamo » (cahier §10): one question per kind of project, asked the
 * evening after a partner flags it. Never part of the daily rotation.
 */
const PROJECT_QUESTIONS = new Map(
  (progettiJson as (Omit<Question, 'percorsi'> & { tipo: ProjectType })[]).map(
    ({ tipo, ...q }): [ProjectType, Question] => [tipo, { ...q, percorsi: [] }],
  ),
);
const BY_ID = new Map([...QUESTIONS, ...PROJECT_QUESTIONS.values()].map((q) => [q.id, q]));
const SKIES = (cieliJson as { cieli: Record<string, Sky> }).cieli;

export function getQuestions(): Question[] {
  return QUESTIONS;
}

export function getProjectQuestion(type: ProjectType): Question {
  return PROJECT_QUESTIONS.get(type) ?? PROJECT_QUESTIONS.get('ALTRO')!;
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
