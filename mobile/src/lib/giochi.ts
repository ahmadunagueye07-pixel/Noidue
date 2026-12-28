// Giochi (maquette 06) : ce que l'écran affiche selon l'envie choisie, les
// parties en cours et la sfida della settimana.
import type { GameDTO, GiochiDTO, SfidaUnit } from '../api/types';
import { longItalianDate, onDay } from './dates';

export const FILTERS = ['Tutti', 'Dolci', 'Divertenti', 'Profondi', 'Torridi'] as const;
export type Filter = (typeof FILTERS)[number];

const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

const utc = (day: string): Date => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};

export function isLocked(g: GameDTO, premium: boolean): boolean {
  return g.premium && !premium;
}

/** `until`: the last day of Premium, as `YYYY-MM-DD`. */
export const premiumLine = (until: string): string =>
  `Premium è aperto per voi due fino ${onDay('al', longItalianDate(until))}.`;

export function gamesFor(v: GiochiDTO, filter: Filter): GameDTO[] {
  return v.games.filter((g) => filter === 'Tutti' || g.tags.includes(filter));
}

export function gameMeta(g: GameDTO): string {
  return `${g.min} min`;
}

/** What the grid holds, with the mood that was chosen. */
export function gridTitle(filter: Filter): string {
  return filter === 'Tutti' ? 'Tutti i giochi' : `I giochi ${filter.toLowerCase()}`;
}

// ── « Stasera vi consigliamo » ─────────────────────────────────────────────

export interface Hero {
  label: string;
  game: GameDTO;
  line: string;
  cta: 'Giocate ora' | 'Scoprite Premium';
}

const LINES: Record<string, string> = {
  quanto: 'Cinque domande su di te, cinque su chi ami',
  disegna: 'Due minuti, un dito, nessun talento richiesto',
  verita: "Per ridere un po' prima di dormire",
  casa: 'Per immaginare insieme la vostra casa',
  complimento: 'Tre minuti per dirvi una cosa bella',
  ricordi: 'Per riguardare insieme i vostri ricordi',
  scegli: 'Dieci scelte veloci, nessuna sbagliata',
  parole: 'Tre parole a testa, senza mostrarle',
  sfida: 'Solo per voi due, a luci basse',
  desideri: 'Solo per voi due, a luci basse',
};

/**
 * One suggestion, another one every day. The very first is « Quanto mi
 * conosci »; with a Casa project, Casa dei sogni comes first until it has been
 * played. Never a game played today or under way while another one is left,
 * and a Torrido only for who looks for one. Null when there is no game.
 */
export function heroFor(v: GiochiDTO, filter: Filter): Hero | null {
  const list = gamesFor(v, filter).filter(
    (g) => filter === 'Torridi' || !g.tags.includes('Torridi'),
  );
  if (!list.length) return null;
  const busy = new Set([...v.playedToday, ...v.partite.map((p) => p.gameId)]);
  const free = list.filter((g) => !busy.has(g.id));
  const pool = free.length ? free : list;
  const first = v.firstTime && filter === 'Tutti';
  const wanted = first ? 'quanto' : v.hasCasaProject && !v.ultime.casa ? 'casa' : null;
  const game =
    pool.find((g) => g.id === wanted) ??
    pool[Math.floor(utc(v.day).getTime() / 86_400_000) % pool.length]!;
  return {
    label: first && game.id === 'quanto' ? 'Il vostro primo gioco' : 'Stasera vi consigliamo',
    game,
    line:
      game.id === 'casa' && v.hasCasaProject
        ? 'Collegato al vostro progetto Casa'
        : (LINES[game.id] ?? 'Per voi due, stasera'),
    cta: isLocked(game, v.premium) ? 'Scoprite Premium' : 'Giocate ora',
  };
}

// ── Games under way ────────────────────────────────────────────────────────

export type UnderWay = GiochiDTO['partite'][number];

export function underWay(v: GiochiDTO, gameId: string): UnderWay | undefined {
  return v.partite.find((p) => p.gameId === gameId);
}

/** Whose turn it is, in one line. */
export function partitaLine(p: UnderWay, partner: string): string {
  switch (p.state) {
    case 'PLAY':
      return p.partnerSealed
        ? `${partner} ha già giocato: tocca a te.`
        : 'Partita iniziata: tocca a te.';
    case 'GUESS':
      return 'Manca solo la tua scelta.';
    case 'WAIT':
      return `La tua parte è pronta: aspettiamo ${partner}.`;
    case 'OPEN':
      return 'Le vostre due parti sono pronte: ora si scopre.';
  }
}

/** The same, in two words, on the game's card. */
export function partitaBadge(p: UnderWay): string {
  if (p.state === 'WAIT') return 'In attesa';
  return p.state === 'OPEN' ? 'Da scoprire' : 'Tocca a te';
}

// ── Sfida della settimana ──────────────────────────────────────────────────

export interface SfidaView {
  segs: boolean[];
  line: string;
  /** The button, while today can still be ticked. */
  mark: string | null;
  won: boolean;
}

const UNITS: Record<
  SfidaUnit,
  { one: string; many: string; first: string; today: string; mark: string }
> = {
  SERA: {
    one: 'sera',
    many: 'sere',
    first: 'la prima',
    today: 'anche stasera',
    mark: 'Fatto stasera, insieme',
  },
  MATTINA: {
    one: 'mattina',
    many: 'mattine',
    first: 'la prima',
    today: 'anche stamattina',
    mark: 'Fatto stamattina, insieme',
  },
  GIORNO: {
    one: 'giorno',
    many: 'giorni',
    first: 'il primo',
    today: 'anche oggi',
    mark: 'Fatto oggi, insieme',
  },
};

/** « 0 sere su 3 », « 1 giorno su 3 · il primo, martedì », « 2 sere su 3 · anche stasera ». */
export function sfidaView(v: GiochiDTO): SfidaView {
  const { days, target, unit } = v.sfida;
  const u = UNITS[unit];
  const done = Math.min(days.length, target);
  const today = days.includes(v.day);
  const won = done >= target;
  // Won or not started: the count alone (the card's corner already says « Fino a domenica »).
  // Never « 0 mattine su » and « 3 » alone on the next line.
  let line = `${done} ${done === 1 ? u.one : u.many} su ${target}`.replace(/ /g, '\u00a0');
  if (!won && today) line += ` · ${u.today}`;
  else if (!won && done) line += ` · ${u.first}, ${GIORNI[utc(days[0]!).getUTCDay()]}`;
  return {
    segs: Array.from({ length: target }, (_, i) => i < done),
    line,
    mark: won || today ? null : u.mark,
    won,
  };
}
