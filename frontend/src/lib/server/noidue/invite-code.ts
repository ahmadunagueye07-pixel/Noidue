// Code couple : 6 caractères, affichés comme dans la maquette (« G&M-214K »).
// Alphabet Crockford sans I, L, O, U pour éviter les confusions à la saisie.
import crypto from 'node:crypto';

const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ';
const ALNUM = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function pick(alphabet: string, rand: () => number): string {
  return alphabet[Math.floor(rand() * alphabet.length)]!;
}

const secureRand = (): number => crypto.randomInt(0, 1_000_000) / 1_000_000;

export function makeInviteCode(firstName: string, rand: () => number = secureRand): string {
  const initial =
    firstName
      .normalize('NFD')
      .replace(/[^a-zA-Z]/g, '')
      .charAt(0)
      .toUpperCase() || 'N';
  const digits = [0, 1, 2].map(() => pick('0123456789', rand)).join('');
  return `${initial}${pick(LETTERS, rand)}${digits}${pick(ALNUM, rand)}`;
}

export function displayInviteCode(stored: string): string {
  return `${stored.slice(0, 1)}&${stored.slice(1, 2)}-${stored.slice(2)}`;
}

/** Accepts what a partner types or pastes: `g&m-214k`, a full invite link… */
export function normalizeInviteCode(input: string): string {
  const last = input.trim().split('/').pop() ?? '';
  return last.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}
