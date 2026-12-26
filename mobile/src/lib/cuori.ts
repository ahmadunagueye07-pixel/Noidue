// Les cœurs de Noidue, sans écran : leur dessin, leurs chemins, et quand un
// « Ti penso » est nouveau. Une seule idée partout, « la dolce metà » : un cœur
// fait de deux moitiés, une par partenaire, qui n'en font qu'un.

// ── Le dessin (grille de 24 × 24) ──────────────────────────────────────────

const LEFT = 'C10.9 4.9 9.1 3.8 7.2 3.8 C4.4 3.8 2.4 6 2.4 8.8 C2.4 13.4 7 16.9 12 20.8';
const RIGHT = 'C13.1 4.9 14.9 3.8 16.8 3.8 C19.6 3.8 21.6 6 21.6 8.8 C21.6 13.4 17 16.9 12 20.8';
/** The two halves are cut along this one curve, so they close with no gap. */
const BACK = 'C9.4 15.6 14.6 11.2 12 7';

export const LEFT_HALF = `M12 7 ${LEFT} ${BACK} Z`;
export const RIGHT_HALF = `M12 7 ${RIGHT} ${BACK} Z`;
export const SEAM = `M12 20.8 ${BACK}`;
export const HEART = `M12 7 ${LEFT} C17 16.9 21.6 13.4 21.6 8.8 C21.6 6 19.6 3.8 16.8 3.8 C14.9 3.8 13.1 4.9 12 7 Z`;

export type HeartTint = 'terracotta' | 'bordeaux' | 'rose' | 'gold';

// ── Les chemins ────────────────────────────────────────────────────────────

/** An interpolation the phone can play alone: no easing in it, only points. */
export interface Track {
  inputRange: number[];
  outputRange: number[];
}

export const easeOut = (p: number) => 1 - (1 - p) ** 3;
export const easeIn = (p: number) => p * p;

/** `f` played between two moments of an animation that goes from 0 to 1. */
export function track(from: number, to: number, f: (p: number) => number, steps = 12): Track {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const p = i / steps;
    inputRange.push(from + (to - from) * p);
    outputRange.push(f(p));
  }
  return { inputRange, outputRange };
}

/** Several tracks one after the other; between two, the value waits where it was. */
export function chain(...tracks: Track[]): Track {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (const t of tracks)
    t.inputRange.forEach((x, i) => {
      // Two tracks that touch share their moment: the first one keeps it.
      if (inputRange.length && x <= inputRange[inputRange.length - 1]!) return;
      inputRange.push(x);
      outputRange.push(t.outputRange[i]!);
    });
  return { inputRange, outputRange };
}

// ── Le fond : quelques cœurs pâles qui montent ─────────────────────────────

export interface DriftHeart {
  /** Where across the screen, 0 to 1. */
  x: number;
  size: number;
  tint: HeartTint;
  opacity: number;
  /** Time to cross the screen: slow, never the first thing one sees. */
  seconds: number;
  /** How far it already is when the page opens, 0 (bottom) to 1. */
  at: number;
  sway: number;
  tilt: number;
}

/** Behind a cream page: they show between the cards. */
export const DRIFT: readonly DriftHeart[] = [
  { x: 0.04, size: 24, tint: 'rose', opacity: 0.7, seconds: 24, at: 0.62, sway: 8, tilt: -14 },
  { x: 0.22, size: 15, tint: 'terracotta', opacity: 0.2, seconds: 20, at: 0.2, sway: 9, tilt: 10 },
  { x: 0.4, size: 20, tint: 'rose', opacity: 0.6, seconds: 28, at: 0.88, sway: 14, tilt: 8 },
  {
    x: 0.57,
    size: 13,
    tint: 'terracotta',
    opacity: 0.18,
    seconds: 22,
    at: 0.45,
    sway: 8,
    tilt: -8,
  },
  { x: 0.74, size: 28, tint: 'rose', opacity: 0.55, seconds: 30, at: 0.08, sway: 16, tilt: 12 },
  {
    x: 0.87,
    size: 16,
    tint: 'terracotta',
    opacity: 0.2,
    seconds: 21,
    at: 0.75,
    sway: 8,
    tilt: -12,
  },
  { x: 0.97, size: 22, tint: 'rose', opacity: 0.7, seconds: 26, at: 0.34, sway: 7, tilt: 6 },
];

/** Inside the bordeaux card of the ritual, tone on tone: the words stay first. */
export const EMBERS: readonly DriftHeart[] = [
  { x: 0.1, size: 34, tint: 'rose', opacity: 0.13, seconds: 19, at: 0.3, sway: 10, tilt: -12 },
  { x: 0.29, size: 18, tint: 'rose', opacity: 0.17, seconds: 15, at: 0.72, sway: 9, tilt: 10 },
  { x: 0.47, size: 48, tint: 'rose', opacity: 0.09, seconds: 23, at: 0.12, sway: 12, tilt: 8 },
  { x: 0.64, size: 22, tint: 'rose', opacity: 0.15, seconds: 17, at: 0.52, sway: 10, tilt: -10 },
  { x: 0.82, size: 40, tint: 'rose', opacity: 0.11, seconds: 21, at: 0.86, sway: 10, tilt: 12 },
  { x: 0.93, size: 16, tint: 'rose', opacity: 0.18, seconds: 14, at: 0.42, sway: 7, tilt: -6 },
];

// ── L'envol : une poignée de petits cœurs ─────────────────────────────────

export interface FlyingHeart {
  size: number;
  tint: HeartTint;
  /** Where it ends, from where it was born. */
  dx: number;
  dy: number;
  sway: number;
  tilt: number;
  /** Its own part of the flight, between 0 and 1. */
  from: number;
  to: number;
}

const TINTS: readonly HeartTint[] = [
  'rose',
  'terracotta',
  'gold',
  'rose',
  'bordeaux',
  'terracotta',
];

/** Spread out, never twice the same, and yet always the same flight. */
const spread = (i: number, k: number) => (((i + 1) * k) % 1) * 2 - 1;

/** `room`: how high they may climb. */
export function flight(count: number, room: number): FlyingHeart[] {
  return Array.from({ length: count }, (_, i): FlyingHeart => {
    const side = spread(i, 0.618);
    const high = (spread(i, 0.755) + 1) / 2;
    const from = (0.26 * i) / count;
    return {
      size: 13 + Math.round(high * 11),
      tint: TINTS[i % TINTS.length]!,
      dx: Math.round(side * 96),
      dy: -Math.round(room * (0.4 + 0.5 * high)),
      sway: Math.round(8 + 8 * Math.abs(spread(i, 0.382))),
      tilt: Math.round(side * 22),
      from,
      to: Math.min(1, from + 0.64 + 0.12 * high),
    };
  });
}

// ── « Ti penso » ───────────────────────────────────────────────────────────

/** ISO moments compare as they are written. */
export const isNewHeart = (at: string | null | undefined, seen: string): at is string =>
  !!at && at > seen;

const two = (n: number) => String(n).padStart(2, '0');

/** Under the greeting, for the rest of the day; the time is the phone's. */
export function heartLine(partner: string, at: string): string {
  const d = new Date(at);
  return `${partner} ti ha pensato · ${two(d.getHours())}:${two(d.getMinutes())}`;
}
