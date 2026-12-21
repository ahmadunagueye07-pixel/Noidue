// Giochi (maquette 06) : ce que l'écran affiche selon l'envie choisie, la
// sfida della settimana, et les étapes d'une partie de Casa dei sogni.
import type { CasaDTO, GameDTO, GiochiDTO } from '../api/types';

export const FILTERS = ['Tutti', 'Dolci', 'Divertenti', 'Profondi', 'Torridi'] as const;
export type Filter = (typeof FILTERS)[number];

const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

export function isLocked(g: GameDTO, premium: boolean): boolean {
  return g.premium && !premium;
}

export function gamesFor(v: GiochiDTO, filter: Filter): GameDTO[] {
  return v.games.filter((g) => filter === 'Tutti' || g.tags.includes(filter));
}

export interface Hero {
  label: string;
  game: GameDTO;
  line: string;
  cta: 'Giocate ora' | 'Scoprite Premium';
}

/** « Stasera vi consigliamo » : one game per mood, Casa linked to the project. */
export function heroFor(v: GiochiDTO, filter: Filter): Hero {
  const pick = (id: string) => v.games.find((g) => g.id === id) ?? v.games[0]!;
  let id: string;
  let line: string;
  if (v.firstTime && filter === 'Tutti') {
    id = 'quanto';
    line = 'Il gioco giusto per cominciare';
  } else if (filter === 'Dolci') {
    id = 'ricordi';
    line = 'Per riguardare insieme i vostri ricordi';
  } else if (filter === 'Divertenti') {
    id = 'verita';
    line = "Per ridere un po' prima di dormire";
  } else if (filter === 'Torridi') {
    id = 'desideri';
    line = 'Solo per voi due, a luci basse';
  } else {
    id = 'casa';
    line = v.hasCasaProject
      ? 'Collegato al vostro progetto Casa'
      : 'Per immaginare insieme la vostra casa';
  }
  const game = pick(id);
  return {
    label: v.firstTime && filter === 'Tutti' ? 'Il vostro primo gioco' : 'Stasera vi consigliamo',
    game,
    line,
    cta: isLocked(game, v.premium) ? 'Scoprite Premium' : 'Giocate ora',
  };
}

export interface SfidaView {
  done: number;
  segs: boolean[];
  line: string;
  canMark: boolean;
  won: boolean;
}

/** « 0 sere su 3 », « 1 sera su 3 · la prima, martedì », « 2 sere su 3 · anche stasera ». */
export function sfidaView(v: GiochiDTO): SfidaView {
  const { days, target } = v.sfida;
  const done = Math.min(days.length, target);
  const tonight = days.includes(v.day);
  const won = done >= target;
  const n = `${done} ${done === 1 ? 'sera' : 'sere'} su ${target}`;
  // Won or not started: the count alone (the card's corner already says « Fino a domenica »).
  let line = n;
  if (!won && tonight) line = `${n} · anche stasera`;
  else if (!won && done) {
    const [y, m, d] = days[0]!.split('-').map(Number) as [number, number, number];
    line = `${n} · la prima, ${GIORNI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`;
  }
  return {
    done,
    segs: Array.from({ length: target }, (_, i) => i < done),
    line,
    canMark: !won && !tonight,
    won,
  };
}

export function gameMeta(g: GameDTO): string {
  return `2 · ${g.min} min`;
}

// ── Casa dei sogni ─────────────────────────────────────────────────────────

export type CasaPhase =
  | { kind: 'pick'; round: number }
  | { kind: 'wait'; round: number }
  | { kind: 'reveal'; round: number; same: boolean }
  | { kind: 'end' };

/**
 * Where I am in the game. `seen` = rooms whose reveal I already left with
 * « Prossima stanza ». A room both chose and I have not seen yet is revealed.
 */
export function casaPhase(c: CasaDTO, seen: number): CasaPhase {
  for (let r = 0; r < c.picks.length; r++) {
    const p = c.picks[r]!;
    if (p.mine === null) return { kind: 'pick', round: r };
    if (p.partner === undefined) return { kind: 'wait', round: r };
    if (r >= seen) return { kind: 'reveal', round: r, same: p.mine === p.partner };
  }
  return { kind: 'end' };
}

/**
 * How many rooms are already behind me when the game is reopened: every room
 * both chose, except the last one, whose reveal is shown again.
 */
export function casaSeenOnOpen(c: CasaDTO): number {
  const both = c.picks.filter((p) => p.mine !== null && p.partner !== undefined).length;
  return c.finished ? c.picks.length : Math.max(0, both - 1);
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

export function casaEnd(c: CasaDTO): { met: string; talk: string | null } {
  const met = c.rounds
    .filter((_, i) => c.picks[i]!.mine === c.picks[i]!.partner)
    .map((r) => r.short);
  const talk = c.rounds
    .filter((_, i) => c.picks[i]!.partner !== undefined && c.picks[i]!.mine !== c.picks[i]!.partner)
    .map((r) => r.short);
  return {
    met: met.length
      ? `Vi siete incontrati ${joinIt(met.map(su))}.`
      : 'Tre scelte diverse: tre bei temi per stasera.',
    talk: met.length && talk.length ? `Da raccontarvi a voce: ${joinIt(talk)}.` : null,
  };
}
