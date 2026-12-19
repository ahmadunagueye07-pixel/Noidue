// Règle d'or côté écran : le voile ne connaît que « a répondu ou non ».
// Sa hauteur est fixe, il ne reçoit jamais le texte : rien ne trahit la
// longueur ni le début de la réponse de l'autre.
import type { TodayDTO } from '../api/types';

export const VEIL_HEIGHT = 72;

export type DomandaState = 'morning' | 'todo' | 'waiting' | 'revealed';

export function domandaState(t: TodayDTO): DomandaState {
  if (!t.question) return 'morning';
  if (!t.mine) return 'todo';
  return t.partner.text !== undefined ? 'revealed' : 'waiting';
}

export interface VeilModel {
  height: number;
  count: number;
  lockText: string;
}

export function veilModel(t: TodayDTO, partner: string): VeilModel {
  const theyAnswered = t.partner.hasAnswered;
  const count = (t.mine ? 1 : 0) + (theyAnswered ? 1 : 0);
  let lockText: string;
  if (t.mine) lockText = `${partner} non ha ancora risposto. Ti avvisiamo appena lo fa.`;
  else if (theyAnswered)
    lockText = `La risposta di ${partner} è qui, ma resta chiusa finché non rispondi anche tu.`;
  else
    lockText = `${partner} non ha ancora risposto. Le risposte si aprono insieme, quando ci siete tutti e due.`;
  return { height: VEIL_HEIGHT, count, lockText };
}
