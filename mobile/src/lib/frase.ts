// « La frase a metà » : une phrase par semaine, un début et une fin écrits sans
// se voir. Ce que chaque écran en dit, et ce que le champ accepte ; qui commence
// et quand elle s'ouvre, c'est le serveur qui le sait.
// Pur : les écrans rendent, les règles sont ici.
import type { SentenceDTO, TodayDTO } from '../api/types';
import { formatItalianDate } from './dates';
import { messageFor } from './errors.it';
import type { Side } from './filo';
import { aPartner, diPartner, eNome } from './italian';

export type SentenceState = 'write' | 'waiting' | 'whole';

export function sentenceState(s: SentenceDTO): SentenceState {
  if (s.whole) return 'whole';
  return s.mine === null ? 'write' : 'waiting';
}

/** « A te l'inizio, a Marco la fine. » */
export function whoWrites(s: SentenceDTO, partner: string): string {
  const [mine, theirs] = s.first ? ["l'inizio", 'la fine'] : ['la fine', "l'inizio"];
  return `A te ${mine}, ${aPartner(partner)} ${theirs}.`;
}

/** The words given to me, open where the others go. */
export const starterShown = (s: SentenceDTO) => `${s.first ? '' : '…'}${s.starter}…`;

/** « Giulia e Marco, mercoledì 30 dicembre »: who opened the space comes first. */
export function signature(mine: Side, me: string, partner: string, day: string): string {
  const both =
    mine === 'left'
      ? `${me || 'Tu'} ${eNome(partner || 'il tuo partner')}`
      : `${partner || 'Il tuo partner'} ${eNome(me || 'tu')}`;
  return `${both}, ${formatItalianDate(day).toLowerCase()}`;
}

// ── Scrivere la propria metà ───────────────────────────────────────────────

/** As on the server (sentence-content.ts). */
export const HALF_MAX = 46;
const FEW_LEFT = 10;

/** The field holds one line, whatever is typed or pasted. */
export const oneLine = (text: string) => text.replace(/\s+/g, ' ').trimStart();

/** Marks alone are not a half: the server takes them off around it. */
export const canSeal = (text: string) => /[^\s.,;:!?…–—-]/.test(text);

export function leftLine(text: string): string | null {
  const left = HALF_MAX - text.length;
  if (left > FEW_LEFT) return null;
  if (left <= 0) return 'Lo spazio è finito: va bene così.';
  return left === 1 ? 'Ancora 1 carattere' : `Ancora ${left} caratteri`;
}

/** Under the field: what makes it a game, then how many letters are left. */
export function noteUnder(s: SentenceDTO, partner: string, text: string): string {
  return (
    leftLine(text) ??
    (s.first
      ? `${partner || 'Il tuo partner'} la finirà senza averla letta.`
      : 'Non sai come comincia: è questo il bello.')
  );
}

export function sealText(s: SentenceDTO, partner: string): string {
  const next = s.partnerSealed
    ? `La metà ${diPartner(partner)} ti aspetta: subito dopo si aprono insieme.`
    : `${appena(partner)}, la frase si apre intera.`;
  return `Da qui non si cambia più. ${next}`;
}

const appena = (partner: string) => `Appena ${partner || 'il tuo partner'} avrà scritto la sua`;

const REFUSED: Record<string, string> = {
  ALREADY_SEALED: 'La tua metà è già al sicuro.',
  NOT_YET: 'La frase di questa settimana arriva mercoledì sera.',
  INVALID_DAY: 'Questa frase è passata: mercoledì ne arriva una nuova.',
};

export const fraseError = (code: string) => REFUSED[code] ?? messageFor(code);

// ── Dove si incontra ───────────────────────────────────────────────────────

const WHOLE = {
  title: 'La vostra frase è intera',
  line: 'Due metà, una frase: leggetela insieme.',
};
const WRITE = 'Scrivi la tua metà';
const DISCOVER = 'Scopritela';

const toWrite = (s: SentenceDTO, partner: string) => ({
  title: 'La frase a metà',
  line: s.partnerSealed
    ? `${partner || 'Il tuo partner'} ha scritto la sua metà: aspetta la tua.`
    : whoWrites(s, partner),
});

/**
 * The row on Oggi: only when there is something for me to write, once tonight's
 * question has its answer, or to discover. `read`: it was opened on this phone.
 */
export function invitation(
  t: Pick<TodayDTO, 'sentence' | 'question' | 'mine'>,
  partner: string,
  { read, queued }: { read: boolean; queued: boolean },
): { title: string; line: string } | null {
  const s = t.sentence;
  if (!s) return null;
  const state = sentenceState(s);
  if (state === 'whole') return read ? null : WHOLE;
  const asked = !!t.question && !t.mine && !queued;
  return state === 'write' && !asked ? toWrite(s, partner) : null;
}

/** What the end of the evening adds, in Domanda. */
export function afterEvening(
  s: SentenceDTO | null,
  partner: string,
  read: boolean,
): { line: string; button: string } | null {
  if (!s) return null;
  const state = sentenceState(s);
  if (state === 'whole')
    return read ? null : { line: 'E la vostra frase è intera.', button: DISCOVER };
  if (state === 'waiting') return null;
  return {
    line: s.partnerSealed
      ? `${partner || 'Il tuo partner'} ha già scritto la sua metà della frase: manca la tua.`
      : `E una frase da scrivere in due: a te ${s.first ? "l'inizio" : 'la fine'}.`,
    button: WRITE,
  };
}

export interface WeekCard {
  title: string;
  line: string;
  /** Leads to the page of the sentence. */
  button: string | null;
  /** The sentence itself, once it was discovered. */
  text: string | null;
}

/** Under the heart of its week. */
export function weekCard(s: SentenceDTO, partner: string, read: boolean): WeekCard {
  const state = sentenceState(s);
  if (state === 'write') return { ...toWrite(s, partner), button: WRITE, text: null };
  if (state === 'waiting')
    return {
      title: 'La frase a metà',
      line: `La tua metà è sigillata. ${appena(partner)}, si apre intera.`,
      button: null,
      text: null,
    };
  if (!read) return { ...WHOLE, button: DISCOVER, text: null };
  return {
    title: 'La vostra frase',
    line: formatItalianDate(s.whole!.day),
    button: null,
    text: s.whole!.text,
  };
}
