// Le contenu des parties (frontend/content/giochi.it.json) et son tirage.
// Un identifiant de contenu est définitif : les parties passées s'y réfèrent.
// Pur : aucun accès à la base.
import giochiJson from '../../../../content/giochi.it.json';

/**
 * How a game is played.
 * - `choices`: one choice per round; `drawing`, `text`, `words`: one piece each.
 * - `lie` and `wishes` have a second step: a choice among the partner's three.
 * - `cards`: one phone for two, nothing to seal.
 */
export type PartitaKind = 'choices' | 'text' | 'words' | 'drawing' | 'lie' | 'wishes' | 'cards';

export interface GameRules {
  kind: PartitaKind;
  /** How many items are drawn for one game. */
  rounds: number;
}

export const RULES: Readonly<Record<string, GameRules>> = {
  quanto: { kind: 'choices', rounds: 10 },
  scegli: { kind: 'choices', rounds: 10 },
  casa: { kind: 'choices', rounds: 5 },
  disegna: { kind: 'drawing', rounds: 1 },
  verita: { kind: 'lie', rounds: 1 },
  complimento: { kind: 'text', rounds: 1 },
  parole: { kind: 'words', rounds: 1 },
  desideri: { kind: 'wishes', rounds: 1 },
  ricordi: { kind: 'cards', rounds: 5 },
  sfida: { kind: 'cards', rounds: 5 },
};

/** A second step after the reveal: guess the lie, choose a wish. */
export function hasSecondStep(kind: PartitaKind): boolean {
  return kind === 'lie' || kind === 'wishes';
}

interface Item {
  id: string;
}
export interface QuantoItem extends Item {
  /** Asked to the person it is about, then to the one who guesses. */
  io: string;
  tu: string;
  opts: string[];
}
export interface ScegliItem extends Item {
  a: string;
  b: string;
}
export interface CasaItem extends Item {
  title: string;
  /** « la cucina » : for the last page. */
  short: string;
  q: string;
  opts: string[];
}
export interface PromptItem extends Item {
  text: string;
  seconds?: number;
}

export interface Pools {
  quanto: QuantoItem[];
  scegli: ScegliItem[];
  casa: CasaItem[];
  disegna: PromptItem[];
  verita: PromptItem[];
  complimento: PromptItem[];
  parole: PromptItem[];
  desideri: PromptItem[];
  ricordi: PromptItem[];
  sfida: PromptItem[];
}

export const POOLS = giochiJson as Pools & { daRivedere: boolean };

/** What was drawn for one game, as kept in the database (GameSession.deck). */
export interface Deck {
  items: string[];
  /** Quanto mi conosci: even rounds are about this person, odd ones about the other. */
  first?: string;
  /** Ricordi a sorpresa: the past evening whose answers open the game. */
  day?: string;
}

/** Each game's items by id. */
const INDEX = new Map(
  Object.keys(RULES).map((gameId) => [
    gameId,
    new Map((POOLS[gameId as keyof Pools] as Item[]).map((i) => [i.id, i])),
  ]),
);

/** The items of a deck, in order; null when one is unknown (a newer server wrote it). */
export function itemsOf<T extends Item>(gameId: string, deck: Deck): T[] | null {
  const pool = INDEX.get(gameId);
  if (!pool) return null;
  const items = deck.items.map((id) => pool.get(id));
  return items.every((i) => i !== undefined) ? (items as T[]) : null;
}

export function readDeck(raw: unknown): Deck | null {
  const d = raw as Partial<Deck> | null;
  if (!d || !Array.isArray(d.items) || !d.items.length) return null;
  if (!d.items.every((i) => typeof i === 'string')) return null;
  return {
    items: d.items,
    ...(typeof d.first === 'string' ? { first: d.first } : {}),
    ...(typeof d.day === 'string' ? { day: d.day } : {}),
  };
}

/** FNV-1a: a stable order that looks shuffled, the same on every server. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/**
 * Draws a game: first what this couple has seen the least, then in an order of
 * their own (`seed`). `past` = the items of every game they already played.
 */
export function drawItems(
  gameId: string,
  past: readonly (readonly string[])[],
  seed: string,
): string[] {
  const { rounds } = RULES[gameId]!;
  const ids = [...INDEX.get(gameId)!.keys()];
  const seen = new Map<string, number>();
  for (const items of past) for (const id of items) seen.set(id, (seen.get(id) ?? 0) + 1);
  const drawn = ids
    .map((id) => ({ id, n: seen.get(id) ?? 0, h: hash(`${seed}:${id}`) }))
    .sort((a, b) => a.n - b.n || a.h - b.h || a.id.localeCompare(b.id))
    .slice(0, rounds)
    .map((x) => x.id);
  // A house is visited in order: the kitchen before the colour of the walls.
  return gameId === 'casa' ? drawn.sort((a, b) => ids.indexOf(a) - ids.indexOf(b)) : drawn;
}
