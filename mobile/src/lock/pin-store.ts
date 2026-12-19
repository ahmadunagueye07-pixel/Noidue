// Le code de secours, sur ce téléphone seulement (décision n° 7) : haché
// (SHA-256, sel aléatoire) dans le trousseau, lisible seulement téléphone
// déverrouillé, jamais copié dans une sauvegarde. Pour quatre chiffres, le
// hachage évite seulement de garder le code en clair : la vraie protection est
// le trousseau, avec la limite d'essais (lib/pin.ts), elle aussi au trousseau
// pour qu'un redémarrage de l'app ne la remette pas à zéro.
import * as Crypto from 'expo-crypto';
import { isValidPin, pinDigestInput } from '../lib/pin';
import { secure } from '../lib/storage';

const PIN = 'noidue.pin.v1';
const FAILURES = 'noidue.pinFailures.v1';

interface StoredPin {
  salt: string;
  hash: string;
}

export interface Failures {
  /** Wrong codes in a row. */
  count: number;
  /** When the last one was typed (ms). */
  at: number;
}

const digest = (pin: string, salt: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pinDigestInput(pin, salt));

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** null: no code on this phone. Throws when the keychain cannot be read. */
async function readPin(): Promise<StoredPin | null> {
  const raw = await secure.get(PIN);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<StoredPin>;
    return typeof p.salt === 'string' && typeof p.hash === 'string'
      ? { salt: p.salt, hash: p.hash }
      : null;
  } catch {
    return null;
  }
}

export async function hasPin(): Promise<boolean> {
  return (await readPin()) != null;
}

/** A new code: a new salt, and the count of wrong codes starts again. */
export async function savePin(pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error('INVALID_PIN');
  const salt = hex(Crypto.getRandomBytes(16));
  await secure.set(PIN, JSON.stringify({ salt, hash: await digest(pin, salt) }));
  await secure.remove(FAILURES);
}

export async function checkPin(pin: string): Promise<boolean> {
  const stored = await readPin();
  if (!stored || !isValidPin(pin)) return false;
  return (await digest(pin, stored.salt)) === stored.hash;
}

export async function readFailures(): Promise<Failures> {
  const raw = await secure.get(FAILURES);
  if (!raw) return { count: 0, at: 0 };
  try {
    const f = JSON.parse(raw) as Partial<Failures>;
    const count = typeof f.count === 'number' && f.count > 0 ? Math.floor(f.count) : 0;
    return { count, at: typeof f.at === 'number' ? f.at : 0 };
  } catch {
    return { count: 0, at: 0 };
  }
}

export async function recordFailure(now = Date.now()): Promise<Failures> {
  const next = { count: (await readFailures()).count + 1, at: now };
  await secure.set(FAILURES, JSON.stringify(next));
  return next;
}

export async function resetFailures(): Promise<void> {
  await secure.remove(FAILURES);
}

/** The lock goes, or the account leaves this phone: nothing of the code stays. */
export async function clearPin(): Promise<void> {
  await secure.remove(PIN);
  await secure.remove(FAILURES);
}
