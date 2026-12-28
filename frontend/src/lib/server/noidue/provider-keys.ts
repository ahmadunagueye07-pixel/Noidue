// Apple et Google signent leurs jetons avec des clés publiques à relire chez
// eux. Quand ces clés ne répondent pas, le jeton n'est pas faux : c'est une
// panne, et la personne doit pouvoir réessayer.
import 'server-only';
import { errors } from 'jose';

const NO_ANSWER = new Set(['ERR_JOSE_GENERIC', 'ERR_JWKS_TIMEOUT', 'ERR_JWKS_INVALID']);

/** Did the check fail because the provider's keys could not be read? */
export function keysUnreachable(err: unknown): boolean {
  if (err instanceof errors.JOSEError) return NO_ANSWER.has(err.code);
  return err instanceof TypeError && /fetch/i.test(err.message);
}
