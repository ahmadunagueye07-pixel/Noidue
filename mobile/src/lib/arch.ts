// L'arche des pages d'accueil prend la place que laissent les mots et les
// boutons : sur un petit téléphone, la connexion n'est jamais sous le bord.

/** The arch of the mockup, 232 × 268. */
const RATIO = 232 / 268;
const LEAST = 120;

export function archFor(room: number, max = 268): { width: number; height: number } {
  const height = Math.round(Math.min(max, Math.max(LEAST, room)));
  return { width: Math.round(height * RATIO), height };
}
