// « Sign in with Apple » : à la connexion, l'app envoie un code à usage
// unique ; on l'échange contre un refresh token, gardé chiffré
// (NOIDUE_DATA_KEY). À la suppression du compte, on le révoque chez Apple
// (règle App Store 5.1.1(v)). Sans les clés Apple, tout est inerte.
import 'server-only';
import { importPKCS8, SignJWT } from 'jose';
import { decrypt, encrypt } from '@/lib/server/crypto';

const APPLE = 'https://appleid.apple.com';
const TIMEOUT_MS = 5_000;

interface AppleConfig {
  teamId: string;
  keyId: string;
  privateKey: string;
  bundleId: string;
  dataKey: string;
}

interface Deps {
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
}

function config(): AppleConfig | null {
  const teamId = process.env.APPLE_TEAM_ID;
  const keyId = process.env.APPLE_KEY_ID;
  const privateKey = process.env.APPLE_PRIVATE_KEY;
  const bundleId = process.env.APPLE_BUNDLE_ID;
  const dataKey = process.env.NOIDUE_DATA_KEY;
  if (!teamId || !keyId || !privateKey || !bundleId || !dataKey) return null;
  // Env files keep the .p8 key on one line, with literal "\n".
  return { teamId, keyId, privateKey: privateKey.replace(/\\n/g, '\n'), bundleId, dataKey };
}

export function isAppleRevocationConfigured(): boolean {
  return config() !== null;
}

/** The short-lived JWT Apple asks for instead of a client secret. */
async function clientSecret(cfg: AppleConfig): Promise<string> {
  const key = await importPKCS8(cfg.privateKey, 'ES256');
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: cfg.keyId })
    .setIssuer(cfg.teamId)
    .setSubject(cfg.bundleId)
    .setAudience(APPLE)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key);
}

async function post(
  path: string,
  cfg: AppleConfig,
  fields: Record<string, string>,
  deps: Deps,
): Promise<Response> {
  const doFetch = deps.fetch ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const body = new URLSearchParams({
    client_id: cfg.bundleId,
    client_secret: await clientSecret(cfg),
    ...fields,
  });
  return doFetch(`${APPLE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

/** The encrypted refresh token to store, or null (no keys, refusal, network). */
export async function exchangeAppleCode(code: string, deps: Deps = {}): Promise<string | null> {
  const cfg = config();
  if (!cfg) return null;
  try {
    const res = await post('/auth/token', cfg, { code, grant_type: 'authorization_code' }, deps);
    if (!res.ok) return null;
    const json = (await res.json()) as { refresh_token?: unknown };
    return typeof json.refresh_token === 'string' ? encrypt(json.refresh_token, cfg.dataKey) : null;
  } catch {
    return null;
  }
}

/** Revoke a token stored by `exchangeAppleCode`. True when Apple accepted. */
export async function revokeAppleToken(stored: string, deps: Deps = {}): Promise<boolean> {
  const cfg = config();
  if (!cfg) return false;
  try {
    const token = decrypt(stored, cfg.dataKey);
    const res = await post('/auth/revoke', cfg, { token, token_type_hint: 'refresh_token' }, deps);
    return res.ok;
  } catch {
    return false;
  }
}
