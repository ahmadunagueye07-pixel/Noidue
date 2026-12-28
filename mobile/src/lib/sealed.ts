// Règle d'or côté écran : le voile ne connaît que « a répondu ou non ». Il ne
// reçoit jamais le texte : rien ne trahit la longueur ni le début de la réponse
// de l'autre.
import type { TodayDTO } from '../api/types';

export type DomandaState = 'morning' | 'todo' | 'waiting' | 'revealed';

export function domandaState(t: TodayDTO): DomandaState {
  if (!t.question) return 'morning';
  if (!t.mine) return 'todo';
  return t.partner.text !== undefined ? 'revealed' : 'waiting';
}

/** `write` mine; `sealed`, and theirs is awaited; `invited` to open them; `open`. */
export type Phase = 'morning' | 'write' | 'sealed' | 'invited' | 'open';

/** Where the evening is, on this phone; null while the phone still reads what it remembers. */
export function phaseOf(
  state: DomandaState | null,
  { ready, queued, opened }: { ready: boolean; queued: boolean; opened: boolean },
): Phase | null {
  if (!state || state === 'morning') return state;
  if (!ready) return null;
  if (state === 'revealed') return opened ? 'open' : 'invited';
  return state === 'waiting' || queued ? 'sealed' : 'write';
}

export interface VeilModel {
  /** Their answer is here, closed; otherwise its place is kept. */
  sealed: boolean;
  title: string;
  line: string | null;
}

export function veilModel(t: TodayDTO, partner: string): VeilModel {
  return t.partner.hasAnswered
    ? {
        sealed: true,
        title: `${partner} ha già risposto.`,
        line: 'La sua risposta si apre insieme alla tua.',
      }
    : { sealed: false, title: `${partner} non ha ancora risposto.`, line: null };
}

/** Asked before it is sealed: what cannot change any more, and when it opens. */
export function sealText(t: TodayDTO, partner: string): string {
  const next = t.partner.hasAnswered
    ? `${partner} ha già risposto: subito dopo si aprono insieme.`
    : `Appena ${partner} avrà risposto, si aprono insieme.`;
  return `Da qui non si cambia più. ${next}`;
}
