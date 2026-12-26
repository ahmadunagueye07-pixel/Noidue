// Un dessin fait au doigt : un carré de 1000 sur 1000, des traits en
// x, y, x, y… Mêmes limites que PARTITA_LIMITS sur le serveur. Pur.
export const SHEET = { side: 1000, strokes: 300, numbers: 12_000 } as const;

/** Closer than this to the last point, a new one adds nothing the eye can see. */
const STEP = 6;

/** A finger's position, in pixels, on a square of `size` pixels. */
export function toSheet(px: number, size: number): number {
  return Math.min(SHEET.side, Math.max(0, Math.round((px / size) * SHEET.side)));
}

/** The same stroke when the finger has hardly moved: nothing to draw again. */
export function addPoint(stroke: number[], x: number, y: number): number[] {
  const n = stroke.length;
  if (n && Math.hypot(x - stroke[n - 2]!, y - stroke[n - 1]!) < STEP) return stroke;
  return [...stroke, x, y];
}

export function isFull(strokes: readonly number[][]): boolean {
  return (
    strokes.length >= SHEET.strokes || strokes.reduce((n, s) => n + s.length, 0) + 2 > SHEET.numbers
  );
}

/** SVG path of one stroke: rounded between the middles of its points. */
export function strokePath(s: readonly number[]): string {
  if (s.length < 2) return '';
  const start = `M${s[0]} ${s[1]}`;
  // A dot: a line too short to see, that the round ends make visible.
  if (s.length === 2) return `${start}L${s[0]! + 0.1} ${s[1]}`;
  let d = start;
  for (let i = 2; i < s.length - 2; i += 2) {
    const [x, y] = [s[i]!, s[i + 1]!];
    d += `Q${x} ${y} ${(x + s[i + 2]!) / 2} ${(y + s[i + 3]!) / 2}`;
  }
  return `${d}L${s[s.length - 2]} ${s[s.length - 1]}`;
}
