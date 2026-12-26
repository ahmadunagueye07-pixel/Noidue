// Code de secours à 4 chiffres du verrou (décision n° 7) : propre au
// téléphone, gardé haché avec un sel dans SecureStore (lock/pin-store.ts).
// Ici, seulement les règles, sans dépendance native.
export const PIN_LENGTH = 4;
/** After 5 wrong codes, one minute of calm; after 10, sign in again. */
export const PAUSE_AFTER = 5;
export const PAUSE_MS = 60_000;
export const SIGN_OUT_AFTER = 10;
/** From this many attempts left, the pad says how many remain. */
const WARN_FROM = 3;

export function isValidPin(pin: string): boolean {
  return /^[0-9]{4}$/.test(pin);
}

/** The codes anyone tries first: one digit four times, or a straight run (1234, 9876). */
export function isWeakPin(pin: string): boolean {
  const d = [...pin].map(Number);
  const steps = d.slice(1).map((n, i) => n - (d[i] ?? 0));
  return steps.every((s) => s === 0) || steps.every((s) => s === 1) || steps.every((s) => s === -1);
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

/**
 * Seconds left of the pause, for « Riprova tra 42 secondi ». Never more than
 * the pause itself, whatever was stored.
 */
export function pauseSeconds(pauseMs: number): number {
  return Math.ceil(Math.min(PAUSE_MS, Math.max(0, pauseMs)) / 1000);
}

/**
 * The pause is used up only by time measured while the lock is on screen,
 * with a monotonic clock: setting the phone's date forward (or closing the
 * app meanwhile) never shortens it.
 */
export function spendPause(pauseMs: number, elapsedMs: number): number {
  const spent = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  return Math.max(0, pauseMs - spent);
}

/** The line under the dots: calm, and honest about what comes next. */
export function pinNotice(
  failures: number,
  secondsLeft: number,
  justFailed: boolean,
): string | null {
  if (failures <= 0) return null;
  if (secondsLeft > 0)
    return `Troppi tentativi. Riprova tra ${secondsLeft} ${secondsLeft === 1 ? 'secondo' : 'secondi'}.`;
  const left = SIGN_OUT_AFTER - failures;
  if (left <= WARN_FROM)
    return `${left === 1 ? 'Ancora un tentativo' : `Ancora ${left} tentativi`}, poi dovrai accedere di nuovo.`;
  return justFailed ? 'Codice non corretto. Riprova con calma.' : null;
}
