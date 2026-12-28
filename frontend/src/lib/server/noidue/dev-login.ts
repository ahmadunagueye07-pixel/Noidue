// Accès de test par prénom (POST /api/mobile/auth/dev), pour essayer Noidue
// avant d'avoir les comptes Apple / Google. Il existe :
// - en développement local (NOIDUE_DEV_LOGIN=1) ;
// - sur un serveur de test Vercel (déploiement « preview », avec sa propre base
//   de données), seulement avec un code de test (NOIDUE_DEV_LOGIN_CODE).
// Jamais sur le vrai serveur : un déploiement de production le refuse toujours.
import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';

/** A shorter test code keeps the test server shut: it could be guessed. */
export const MIN_TEST_CODE = 12;

export type DevLogin = { kind: 'off' } | { kind: 'open' } | { kind: 'code'; code: string };

/** Letters and digits only, in capitals: a code typed on a phone, with or without dashes. */
export function normalizeTestCode(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase();
}

export function devLogin(env: NodeJS.ProcessEnv = process.env): DevLogin {
  if (env.NOIDUE_DEV_LOGIN !== '1') return { kind: 'off' };
  if (env.NODE_ENV !== 'production') return { kind: 'open' };
  const code = normalizeTestCode(env.NOIDUE_DEV_LOGIN_CODE ?? '');
  if (env.VERCEL_ENV === 'preview' && code.length >= MIN_TEST_CODE) return { kind: 'code', code };
  return { kind: 'off' };
}

/** Constant-time check of a typed code against the test server's code. */
export function testCodeMatches(expected: string, given: unknown): boolean {
  if (typeof given !== 'string') return false;
  const digest = (s: string) => createHash('sha256').update(normalizeTestCode(s)).digest();
  return timingSafeEqual(digest(expected), digest(given));
}
