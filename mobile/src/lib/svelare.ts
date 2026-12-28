// Le moment où les deux réponses s'ouvrent : ce qui se passe, et quand. Les deux
// moitiés se rejoignent au-dessus de la page, qui change dessous ; puis viennent
// les mots du partenaire, les miens, et ce qu'on peut en faire. Tout se compte
// depuis le toucher : la scène (cuori.tsx) et la page (domanda.tsx) s'accordent.

/** The two halves that meet, in ms after the touch. */
export const JOIN = {
  /** The page is hidden: it can change underneath. */
  covered: 120,
  /** The two halves touch, and beat. */
  closed: 560,
  /** The page shows again. */
  lifts: 1000,
  /** Nothing is left of the big heart above it. */
  gone: 1160,
} as const;

/** What opens on the page, in ms after the same touch. */
export const REVEAL = {
  /** Tonight's two threads cross in the heart of the week. */
  threads: 1060,
  theirs: 1300,
  mine: 1700,
  /** What one can answer to it, and the end of the evening. */
  after: 2050,
} as const;

/** The time each of them takes to be there whole. */
export const OPENS_MS = 400;
export const REVEAL_ENDS_MS = REVEAL.after + OPENS_MS;

/** How far the opening is; null once it is over, or when nothing opens: all is simply there. */
export function sinceReveal(at: number | null, now: number): number | null {
  if (at === null) return null;
  const ms = now - at;
  return ms >= 0 && ms < REVEAL_ENDS_MS ? ms : null;
}
