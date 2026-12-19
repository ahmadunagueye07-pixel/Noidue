// Code de secours à 4 chiffres du verrou (décision n° 7) : propre au
// téléphone, gardé haché avec un sel dans SecureStore (lock/pin-store.ts).
// Ici, seulement les règles, sans dépendance native.
export const PIN_LENGTH = 4;
/** After 5 wrong codes, one minute of calm; after 10, sign in again. */
export const PAUSE_AFTER = 5;
export const PAUSE_MS = 60_000;
export const SIGN_OUT_AFTER = 10;

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

/** What the next attempt must wait for, after `failures` wrong codes in a row. */
export function pinPolicy(failures: number): { waitMs: number; signOut: boolean } {
  if (failures >= SIGN_OUT_AFTER) return { waitMs: 0, signOut: true };
  if (failures >= PAUSE_AFTER) return { waitMs: PAUSE_MS, signOut: false };
  return { waitMs: 0, signOut: false };
}

/** The text hashed (SHA-256) and stored: never the code itself. */
export function pinDigestInput(pin: string, salt: string): string {
  return `noidue-pin:${salt}:${pin}`;
}

/** Seconds left of the pause, for « Riprova tra 42 secondi ». */
export function pauseLeft(lastFailureAt: number, failures: number, now: number): number {
  const { waitMs } = pinPolicy(failures);
  return Math.max(0, Math.ceil((lastFailureAt + waitMs - now) / 1000));
}
