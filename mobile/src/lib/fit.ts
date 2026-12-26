// Une tuile étroite (Oggi, « Conti alla rovescia ») : la plus grande taille de
// texte où aucun mot ne se coupe au milieu (« Anniversari-o »). Largeur des
// lettres de Nunito ExtraBold, en em, mesurée sur la police de l'app.
const GROUPS: readonly (readonly [number, string])[] = [
  [0.26, "',.’"],
  [0.27, 'ijìí'],
  [0.28, ' '],
  [0.3, 'IÌ'],
  [0.33, 'l'],
  [0.37, 'J'],
  [0.38, 'f'],
  [0.4, 't'],
  [0.41, 'r'],
  [0.44, '-'],
  [0.48, 'cz'],
  [0.49, 's'],
  [0.53, 'vy'],
  [0.55, 'eèé'],
  [0.56, 'akxàá'],
  [0.57, 'FL'],
  [0.59, 'hnouòóùú'],
  [0.6, '0123456789EÈÉ'],
  [0.61, 'Zbdgpq'],
  [0.63, 'TY'],
  [0.64, 'S'],
  [0.66, 'P'],
  [0.68, 'CX'],
  [0.69, 'BK'],
  [0.7, 'R'],
  [0.73, 'V'],
  [0.74, 'GUÙ'],
  [0.75, 'ANÀ'],
  [0.77, 'D'],
  [0.78, 'H'],
  [0.8, 'OQÒ'],
  [0.86, 'w'],
  [0.88, 'M'],
  [0.89, 'm'],
  [1.12, 'W'],
];
const EM = new Map<string, number>(GROUPS.flatMap(([w, chars]) => [...chars].map((c) => [c, w])));
/** Anything else (an emoji, another alphabet): counted wide, to be safe. */
const OTHER = 1.1;

/** Width of a word, in em of Nunito ExtraBold. */
export function wordEm(word: string): number {
  let w = 0;
  for (const ch of word) w += EM.get(ch) ?? OTHER;
  return w;
}

/**
 * The largest of `sizes` (largest first) at which the longest word of `text`
 * fits in `width`; the smallest when none does (the word then wraps).
 */
export function fitSize(
  text: string,
  width: number,
  sizes: readonly number[] = [14, 13, 12, 11],
): number {
  const longest = Math.max(0, ...text.split(/\s+/).map(wordEm));
  // 2 % of room for rounding: no kerning pair widens a word.
  return sizes.find((s) => longest * s * 1.02 <= width) ?? sizes[sizes.length - 1]!;
}
