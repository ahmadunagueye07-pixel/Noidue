// Une partie à deux, vue du téléphone : ce que je prépare avant de sceller ma
// part, puis les phrases de la découverte. Jamais de score de l'un contre
// l'autre : ce qui est commun rapproche, le reste est un sujet pour le soir.
// Pur : aucun React ici.
import type { PartitaDTO, PartitaKind } from '../api/types';

// ── My part, before it is sealed ───────────────────────────────────────────

/** Kept on the phone until it is sealed: closing the game loses nothing. */
export interface PartDraft {
  choices: (number | null)[];
  texts: string[];
  /** Due verità e una bugia: which sentence is the lie. */
  lie: number | null;
  drawing: number[][];
}

/** What the server takes (PartInput in frontend/src/lib/server/noidue/partite.ts). */
export interface PartBody {
  choices?: number[];
  texts?: string[];
  lie?: number;
  drawing?: number[][];
}

/** Lines to write, and how long each can be (PARTITA_LIMITS on the server). */
const LINES: Partial<Record<PartitaKind, { count: number; max: number }>> = {
  text: { count: 1, max: 500 },
  words: { count: 3, max: 24 },
  lie: { count: 3, max: 140 },
  wishes: { count: 3, max: 160 },
};

export const lineMax = (kind: PartitaKind): number => LINES[kind]?.max ?? 0;

export const draftKey = (id: string): string => `gioco:${id}`;

export function draftFor(p: PartitaDTO, saved: Partial<PartDraft> | null): PartDraft {
  const rounds = p.kind === 'choices' ? p.rounds.length : 0;
  return {
    choices: Array.from({ length: rounds }, (_, i) => saved?.choices?.[i] ?? null),
    texts: Array.from({ length: LINES[p.kind]?.count ?? 0 }, (_, i) => saved?.texts?.[i] ?? ''),
    lie: saved?.lie ?? null,
    drawing: saved?.drawing ?? [],
  };
}

/** The first round without a choice; the number of rounds when there is none. */
export function nextRound(d: PartDraft): number {
  const i = d.choices.indexOf(null);
  return i < 0 ? d.choices.length : i;
}

export function canSeal(p: PartitaDTO, d: PartDraft): boolean {
  switch (p.kind) {
    case 'cards':
      return false;
    case 'choices':
      return !d.choices.includes(null);
    case 'drawing':
      return d.drawing.length > 0;
    default:
      return d.texts.every((t) => t.trim()) && (p.kind !== 'lie' || d.lie !== null);
  }
}

/** Only when `canSeal`. */
export function partBody(p: PartitaDTO, d: PartDraft): PartBody {
  if (p.kind === 'choices') return { choices: d.choices as number[] };
  if (p.kind === 'drawing') return { drawing: d.drawing };
  return {
    texts: d.texts.map((t) => t.trim()),
    ...(p.kind === 'lie' && d.lie !== null ? { lie: d.lie } : {}),
  };
}

/** Nothing left for me to do, and my partner's part or choice is missing. */
export function isWaiting(p: PartitaDTO): boolean {
  return p.state === 'WAIT' || (p.state === 'OPEN' && !p.finished);
}

const ROUND: Record<string, string> = {
  quanto: 'Domanda',
  scegli: 'Scelta',
  casa: 'Stanza',
  ricordi: 'Carta',
  sfida: 'Sfida',
};

/** « Domanda 3 di 10 ». */
export function roundLabel(p: PartitaDTO, round: number): string {
  return `${ROUND[p.gameId] ?? p.name} ${round + 1} di ${p.rounds.length}`;
}

/** « Mare o montagna » : no capital letter after « o », except for a name. */
export function pairLabel(opts: string[]): string {
  const [a = '', b = ''] = opts;
  const rest = /^(Natale|Ferragosto)\b/.test(b) ? b : b.charAt(0).toLowerCase() + b.slice(1);
  return `${a} o ${rest}`;
}

/** What a round is about, in one line, above an answer. */
export function roundTitle(p: PartitaDTO, round: number): string {
  const r = p.rounds[round]!;
  return p.gameId === 'scegli' ? pairLabel(r.opts!) : (r.title ?? r.text);
}

/** Under the options, while I choose. */
export function roundHint(p: PartitaDTO, round: number, partner: string): string {
  switch (p.gameId) {
    case 'quanto':
      return p.rounds[round]!.about === 'ME'
        ? `Rispondi per te: ${partner} proverà a indovinare.`
        : `Cosa risponderebbe ${partner}? Vai a intuito.`;
    case 'scegli':
      return 'Senza pensarci troppo: vale la prima idea.';
    default:
      return `${partner} non vede la tua scelta finché non ha giocato la sua parte.`;
  }
}

// ── Discovering it together ────────────────────────────────────────────────

export function sameAt(p: PartitaDTO, round: number): boolean {
  return p.mine?.choices?.[round] === p.partner?.choices?.[round];
}

/** Under the two answers of a round. */
export function matchLine(
  p: PartitaDTO,
  round: number,
  partner: string,
): { same: boolean; text: string } {
  const same = sameAt(p, round);
  const aboutMe = p.rounds[round]!.about === 'ME';
  switch (p.gameId) {
    case 'quanto':
      if (!same) return { same, text: "Qui c'è una storia da raccontarsi." };
      return { same, text: aboutMe ? `${partner} ti conosce bene.` : 'Hai indovinato.' };
    case 'casa':
      return {
        same,
        text: same
          ? 'Stessa scelta: qui vi ritrovate già.'
          : 'Scelte diverse: un bel tema per stasera.',
      };
    default:
      return { same, text: same ? 'Stessa scelta.' : 'Scelte diverse: raccontatevi il perché.' };
  }
}

/** « la cucina » → « sulla cucina » : the preposition joins the article. */
export function su(short: string): string {
  const m = /^(il|lo|la|i|gli|le|l')\s?(.*)$/.exec(short);
  if (!m) return `su ${short}`;
  const art: Record<string, string> = {
    il: 'sul',
    lo: 'sullo',
    la: 'sulla',
    i: 'sui',
    gli: 'sugli',
    le: 'sulle',
    "l'": "sull'",
  };
  const a = art[m[1]!]!;
  return a.endsWith("'") ? `${a}${m[2]}` : `${a} ${m[2]}`;
}

function joinIt(a: string[]): string {
  return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}`;
}

export interface PartitaEnd {
  title: string;
  /** What you have in common, in one sentence. */
  met: string | null;
  /** What it gives you to talk about. */
  talk: string | null;
}

/** The last page: one result for both, never one against the other. */
export function partitaEnd(p: PartitaDTO): PartitaEnd {
  const total = p.rounds.length;
  const same = p.rounds.filter((_, i) => sameAt(p, i)).length;
  switch (p.gameId) {
    case 'quanto': {
      const met = same
        ? `Insieme ne avete ${same === 1 ? 'indovinata' : 'indovinate'} ${same} su ${total}.`
        : 'Dieci risposte tutte da scoprire.';
      const talk =
        same === total
          ? 'Vi leggete nel pensiero.'
          : 'Ripartite da quelle che vi hanno sorpreso: sono le più belle da raccontare.';
      return { title: 'Quanto vi conoscete', met, talk };
    }
    case 'scegli': {
      if (!same)
        return {
          title: 'Le vostre scelte',
          met: 'Dieci scelte diverse: vi completate.',
          talk: 'Raccontatevi il perché, una alla volta.',
        };
      return {
        title: 'Le vostre scelte',
        met:
          same === total
            ? 'Stessa scelta, tutte e dieci le volte.'
            : `Stessa scelta ${same} ${same === 1 ? 'volta' : 'volte'} su ${total}.`,
        talk: same === total ? null : 'Delle altre, raccontatevi il perché.',
      };
    }
    case 'casa': {
      const rooms = (met: boolean) =>
        p.rounds.filter((_, i) => sameAt(p, i) === met).map((r) => r.short ?? r.text);
      const [met, apart] = [rooms(true), rooms(false)];
      return {
        title: 'La vostra casa dei sogni',
        met: !met.length
          ? 'Cinque scelte diverse: cinque bei temi per stasera.'
          : apart.length
            ? `Vi ritrovate ${joinIt(met.map(su))}.`
            : 'Stessa scelta in tutte e cinque le stanze.',
        talk: met.length && apart.length ? `Da raccontarvi a voce: ${joinIt(apart)}.` : null,
      };
    }
    case 'verita': {
      const s = p.second;
      const found = [s?.mine === s?.lies?.partner, s?.partner === s?.lies?.mine].filter(
        Boolean,
      ).length;
      return {
        title: 'Le vostre bugie',
        met: [
          'Due bugie, e nessuna scoperta: che talento.',
          'Una bugia scoperta, una ben nascosta.',
          'Due bugie, tutte e due scoperte.',
        ][found]!,
        talk: 'Adesso raccontatevi le quattro cose vere.',
      };
    }
    case 'desideri':
      return {
        title: 'I vostri desideri',
        met: 'Ne avete scelto uno a testa. Quando, lo decidete voi.',
        talk: null,
      };
    case 'disegna':
      return { title: 'I vostri ritratti', met: null, talk: 'Vietato chiedere scusa per il naso.' };
    case 'parole':
      return {
        title: 'Le vostre parole',
        met: null,
        talk: 'Leggetele ad alta voce, una alla volta.',
      };
    default:
      return { title: 'Ora potete leggervi', met: null, talk: null };
  }
}

/** « Marco mentre balla. » → « mentre balla. » : the theme of both portraits. */
export function portraitTheme(text: string, partner: string): string {
  return text.startsWith(partner) ? text.slice(partner.length).replace(/^[,\s]+/, '') : text;
}

/** « 1:05 ». */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
