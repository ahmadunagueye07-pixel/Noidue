// Règle du verrou : on redemande Face ID après plus de 30 s en arrière-plan.
export const LOCK_AFTER_MS = 30_000;

export function shouldLock(
  lastBackgroundAt: number | null,
  now: number,
  enabled: boolean,
): boolean {
  if (!enabled) return false;
  if (lastBackgroundAt == null) return true; // ouverture de l'app
  return now - lastBackgroundAt > LOCK_AFTER_MS;
}
