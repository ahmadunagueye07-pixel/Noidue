// « Continuer avec Google » pour l'administration : un aller-retour à part de
// celui du starter et de l'app, qui n'ouvre aucune session de couple et ne
// demande que l'adresse. Le jeton d'identité est vérifié avec les clés de
// Google (signature, destinataire, date, nonce), pas seulement décodé.
import 'server-only';
import { randomBytes } from 'node:crypto';
import { Google, OAuth2RequestError, generateCodeVerifier, generateState } from 'arctic';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { timingSafeCompare } from '@/lib/server/auth';
import { keysUnreachable } from '../provider-keys';

const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

let googleKeys: JWTVerifyGetKey | undefined;
const remoteKeys = (): JWTVerifyGetKey =>
  (googleKeys ??= createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')));

function client(): { google: Google; id: string } | null {
  const id = process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  const app = process.env.APP_URL?.replace(/\/$/, '');
  if (!id || !secret || !app) return null;
  return { google: new Google(id, secret, `${app}/api/console/google/callback`), id };
}

export function googleReady(): boolean {
  return client() !== null;
}

/** Where to send the browser, and what it must bring back in a cookie. */
export function startGoogle(): { url: string; cookie: string } | null {
  const c = client();
  if (!c) return null;
  const state = generateState();
  const verifier = generateCodeVerifier();
  const nonce = randomBytes(16).toString('base64url');
  const url = c.google.createAuthorizationURL(state, verifier, ['openid', 'email']);
  url.searchParams.set('nonce', nonce);
  // « Utiliser un autre compte » must be able to choose another one.
  url.searchParams.set('prompt', 'select_account');
  return { url: url.toString(), cookie: [state, verifier, nonce].join('.') };
}

export type GoogleResult =
  | { ok: true; email: string }
  | { ok: false; reason: 'RETRY' | 'REFUSED' | 'UNAVAILABLE' };

export interface GoogleDeps {
  exchange?: (code: string, verifier: string) => Promise<string>;
  jwks?: JWTVerifyGetKey;
}

export async function finishGoogle(
  back: { code: string; state: string; cookie: string },
  deps: GoogleDeps = {},
): Promise<GoogleResult> {
  const c = client();
  const [state, verifier, nonce] = back.cookie.split('.');
  if (!c || !state || !verifier || !nonce || !timingSafeCompare(state, back.state))
    return { ok: false, reason: 'RETRY' };

  let idToken: string;
  try {
    idToken = deps.exchange
      ? await deps.exchange(back.code, verifier)
      : (await c.google.validateAuthorizationCode(back.code, verifier)).idToken();
  } catch (err) {
    return { ok: false, reason: err instanceof OAuth2RequestError ? 'RETRY' : 'UNAVAILABLE' };
  }
  try {
    const { payload } = await jwtVerify(idToken, deps.jwks ?? remoteKeys(), {
      issuer: ISSUERS,
      audience: c.id,
    });
    if (payload.nonce !== nonce) return { ok: false, reason: 'RETRY' };
    if (payload.email_verified !== true || typeof payload.email !== 'string')
      return { ok: false, reason: 'REFUSED' };
    return { ok: true, email: payload.email };
  } catch (err) {
    return { ok: false, reason: keysUnreachable(err) ? 'UNAVAILABLE' : 'RETRY' };
  }
}
