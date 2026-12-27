// « A doppio filo » : le cœur de la semaine, tissé à deux. Un fil par personne
// et par soir ; le meteo lui donne sa couleur, la réponse le fait traverser.
//
// Les règles et le dessin vivent ici, sans écran ni dépendance. Le même fichier
// existe dans l'app (mobile/src/lib/filo.ts) et sur le serveur, pour les images
// (frontend/src/lib/server/noidue/filo.ts) : un test échoue si l'un change sans
// l'autre.

export type Meteo = 'SERENO' | 'FELICE' | 'STANCO' | 'PIOVOSO' | 'TEMPESTOSO';

/** Colour of a thread, by the weather of its evening. */
export const THREAD: Record<Meteo, string> = {
  SERENO: '#ddb765',
  FELICE: '#c4663b',
  STANCO: '#e6b9b3',
  PIOVOSO: '#7e8f6e',
  TEMPESTOSO: '#6e2434',
};
/** Answered without choosing a weather. */
export const LINEN = '#c8b197';
/** An evening that went by without an answer. */
export const PALE = '#efe2d1';
/** The hem sewn by the sentence written in two halves. */
export const HEM = '#cfa75c';

/**
 * Whose thread: `left` is the partner who opened the space, `right` the one who
 * joined. Never « mine » and « theirs », so that both phones show the same heart.
 */
export type Side = 'left' | 'right';

/** What one partner left of an evening. */
export interface Evening {
  mood: Meteo | null;
  crossed: boolean;
}

export interface HeartDay {
  /** 'YYYY-MM-DD' */
  day: string;
  left: Evening;
  right: Evening;
}

export interface Thread {
  /**
   * `passed` answered; `missed` a past evening without an answer; `waiting`
   * tonight, the weather chosen and the answer still to write; `next` still to
   * come; `before` the two of them had not begun yet, so nothing was missed.
   */
  state: 'passed' | 'missed' | 'waiting' | 'next' | 'before';
  color: string | null;
}

/** Seven threads on each side, Monday first. */
export interface Weave {
  left: Thread[];
  right: Thread[];
  /** The sentence of its week is whole. */
  hem: boolean;
}

export function threadOf(e: { day: string } & Evening, today: string, first: string): Thread {
  if (e.crossed) return { state: 'passed', color: e.mood ? THREAD[e.mood] : LINEN };
  if (e.day < first) return { state: 'before', color: null };
  if (e.day < today) return { state: 'missed', color: PALE };
  if (e.day === today && e.mood) return { state: 'waiting', color: THREAD[e.mood] };
  return { state: 'next', color: null };
}

export function weaveOf(
  days: readonly HeartDay[],
  today: string,
  first: string,
  hem = false,
): Weave {
  const side = (s: Side): Thread[] =>
    days.map((d) => threadOf({ day: d.day, ...d[s] }, today, first));
  return { left: side('left'), right: side('right'), hem };
}

/** Its week is over, or both have answered on its Sunday. */
export function heartFinished(days: readonly HeartDay[], today: string): boolean {
  const sunday = days[6];
  if (!sunday) return false;
  return (
    today > sunday.day || (today === sunday.day && sunday.left.crossed && sunday.right.crossed)
  );
}

/** The hearts of a year, one a week: as many as the poster has places. */
export const YEAR_OF_HEARTS = 52;

/** The thread goes all the way across the heart. */
export function isThrough(t: Thread | undefined): boolean {
  return t?.state === 'passed' || t?.state === 'missed';
}

// ─── The drawing ───────────────────────────────────────────────────────────
// Drawn straight, then turned by 45°: a square of seven threads by seven, ten
// units each, with a half-disc on its top side and one on its left side. Turned,
// the square points down and the half-discs become the two lobes. The left
// threads run along x, the right ones along y.

const THREADS = 7;
const CELL = 10;
const SQUARE = THREADS * CELL;
const LOBE = SQUARE / 2;

export const HEART = 'M0 0A35 35 0 0 1 70 0V70H0A35 35 0 0 1 0 0Z';
/** Turned heart with room for its shadow, for an SVG `viewBox`. */
export const HEART_BOX = { x: -62, y: -14, width: 124, height: 116 } as const;
/** A little more than the outline of the heart (360): the dash of the hem. */
export const HEM_LENGTH = 362;
export const HEM_WIDTH = 1.7;
/** A thread starts outside its lobe and ends past the far side. */
const START = -36;
const END = SQUARE + 1;
/** A little more than a thread: the dash that hides it whole. */
export const THREAD_LENGTH = 108;
/** What is still hidden of a thread that waits at the edge. */
export const EDGE_OFFSET = 78;

/** Path of a thread, or of a line beside it with `offset`. */
export function way(side: Side, index: number, offset = 0, end = END): string {
  const at = index * CELL + CELL / 2 + offset;
  return side === 'left' ? `M${START} ${at}H${end}` : `M${at} ${START}V${end}`;
}

/** Path of a thread that waits at the edge, in its lobe. */
export function edgeWay(side: Side, index: number): string {
  return way(side, index, 0, START + THREAD_LENGTH - EDGE_OFFSET);
}

const EVERY = Array.from({ length: THREADS }, (_, i) => i);

const square = (row: number, col: number) =>
  `M${col * CELL} ${row * CELL}h${CELL}v${CELL}h-${CELL}z`;

/** One square out of two: over it passes the right thread, under it elsewhere. */
export const OVER = EVERY.flatMap((row) =>
  EVERY.filter((col) => onTop(row, col) === 'right').map((col) => square(row, col)),
).join('');

/** The empty loom, seen under the threads still to come. */
export const LOOM = (['left', 'right'] as const)
  .flatMap((side) => EVERY.map((i) => way(side, i, -CELL / 2)))
  .join('');

/** The threads of one side that are through, gathered by colour. */
export function strands(
  weave: Weave,
  side: Side,
  which: (index: number) => boolean = () => true,
): { color: string; d: string }[] {
  const drawn = new Map<string, string>();
  weave[side].forEach((t, i) => {
    if (!t.color || !isThrough(t) || !which(i)) return;
    drawn.set(t.color, (drawn.get(t.color) ?? '') + way(side, i));
  });
  return [...drawn].map(([color, d]) => ({ color, d }));
}

/**
 * Where two threads cross, the one on top dips at both ends of the square: a
 * shade that runs `along` it. The squares of a row, or of a column, share one.
 */
export function shades(
  weave: Weave,
  which: (row: number, col: number) => boolean = () => true,
): { along: 'x' | 'y'; d: string }[] {
  const drawn = new Map<string, { along: 'x' | 'y'; d: string }>();
  for (const row of EVERY)
    for (const col of EVERY) {
      if (!isThrough(weave.left[row]) || !isThrough(weave.right[col]) || !which(row, col)) continue;
      const along = onTop(row, col) === 'left' ? 'x' : 'y';
      const key = along === 'x' ? `x${col}` : `y${row}`;
      const was = drawn.get(key)?.d ?? '';
      drawn.set(key, { along, d: was + square(row, col) });
    }
  return [...drawn.values()];
}

function onTop(row: number, col: number): Side {
  return (row + col) % 2 === 1 ? 'right' : 'left';
}

/** Edge of a thread: the same colour, darker. */
export function cut(color: string): string {
  const dark = [0x2b, 0x0d, 0x14];
  const mixed = dark.map((d, i) => {
    const c = parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(c * 0.72 + d * 0.28)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${mixed.join('')}`;
}

/**
 * The thread under a point of the turned heart (the units of its `viewBox`):
 * the one on top where two cross, the one underneath if nothing covers it yet.
 */
export function threadAt(x: number, y: number, weave: Weave): { side: Side; index: number } | null {
  const u = (x + y) / Math.SQRT2;
  const v = (y - x) / Math.SQRT2;
  if (u > SQUARE || v > SQUARE) return null;
  const row = Math.floor(v / CELL);
  const col = Math.floor(u / CELL);
  const seen = (side: Side, index: number, edge: boolean) => {
    const t = weave[side][index];
    return isThrough(t) || (edge && t?.state === 'waiting') ? { side, index } : null;
  };
  if (v < 0) return Math.hypot(u - LOBE, v) < LOBE ? seen('right', col, true) : null;
  if (u < 0) return Math.hypot(u, v - LOBE) < LOBE ? seen('left', row, true) : null;
  const left = seen('left', row, false);
  const right = seen('right', col, false);
  return onTop(row, col) === 'right' ? (right ?? left) : (left ?? right);
}
