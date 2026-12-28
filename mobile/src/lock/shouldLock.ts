// Règle du verrou (décision n° 7) : à l'ouverture, et au retour après plus de
// 5 minutes en arrière-plan.
export const LOCK_AFTER_MS = 5 * 60_000;

export function shouldLock(
  lastBackgroundAt: number | null,
  now: number,
  enabled: boolean,
): boolean {
  if (!enabled) return false;
  if (lastBackgroundAt == null) return true; // ouverture de l'app
  // Une horloge qui recule (réglée à la main) ne rouvre jamais l'app.
  if (now < lastBackgroundAt) return true;
  return now - lastBackgroundAt > LOCK_AFTER_MS;
}
