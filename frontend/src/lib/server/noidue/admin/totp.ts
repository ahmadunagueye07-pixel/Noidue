// La deuxième étape de l'administration : le code à 6 chiffres d'une
// application d'authentification (RFC 6238 : SHA-1, 30 secondes). Écrit ici
// plutôt qu'avec une bibliothèque : quelques lignes, vérifiées par les
// vecteurs de la norme.
import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const STEP_MS = 30_000;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function toBase32(bytes: Uint8Array): string {
  let out = '';
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ALPHABET[(value >>> bits) & 31];
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function fromBase32(text: string): Buffer {
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of text) {
    const n = ALPHABET.indexOf(char);
    if (n < 0) throw new Error('not base32');
    value = (value << 5) | n;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >>> bits) & 255);
    }
    value &= (1 << bits) - 1;
  }
  return Buffer.from(out);
}

/** 160 bits, the length RFC 4226 recommends. */
export function newSecret(): string {
  return toBase32(randomBytes(20));
}

/** « ABCD EFGH … »: the key, when it is typed by hand. */
export function spacedSecret(secret: string): string {
  return secret.replace(/(.{4})(?=.)/g, '$1 ');
}

export function stepOf(at: Date): number {
  return Math.floor(at.getTime() / STEP_MS);
}

export function totpAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', fromBase32(secret)).update(counter).digest();
  const at = mac[mac.length - 1]! & 15;
  const n = mac.readUInt32BE(at) & 0x7fffffff;
  return String(n % 1_000_000).padStart(6, '0');
}

/**
 * The step a code belongs to, or null. One step either side is accepted: the
 * phone's clock is rarely exact, and a code can change while it is typed.
 */
export function matchingStep(secret: string, code: string, now: Date): number | null {
  if (!/^[0-9]{6}$/.test(code)) return null;
  const current = stepOf(now);
  const given = Buffer.from(code);
  let found: number | null = null;
  for (const step of [current - 1, current, current + 1])
    if (timingSafeEqual(Buffer.from(totpAt(secret, step)), given)) found = step;
  return found;
}

/** What the QR code says; tapped on a phone, it opens the authenticator app. */
export function otpauthUrl(secret: string, account: string): string {
  const q = new URLSearchParams({ secret, issuer: 'Noidue' });
  return `otpauth://totp/Noidue:${encodeURIComponent(account)}?${q}`;
}
