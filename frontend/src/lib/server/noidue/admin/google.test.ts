import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey } from 'jose';
import { finishGoogle, googleReady, startGoogle } from './google';

const CLIENT = 'console.apps.googleusercontent.com';
let privateKey: CryptoKey;
let strangerKey: CryptoKey;
let jwks: JWTVerifyGetKey;

beforeAll(async () => {
  const kp = await generateKeyPair('RS256', { extractable: true });
  privateKey = kp.privateKey as CryptoKey;
  strangerKey = (await generateKeyPair('RS256')).privateKey as CryptoKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(kp.publicKey)), kid: 'k1', alg: 'RS256' }],
  });
});
beforeEach(() => {
  vi.stubEnv('GOOGLE_CLIENT_ID', CLIENT);
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'secret');
  vi.stubEnv('APP_URL', 'https://noidue.example/');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

interface Claims {
  nonce?: string;
  aud?: string;
  iss?: string;
  exp?: string;
  key?: CryptoKey;
  email_verified?: unknown;
  email?: unknown;
}
async function idToken(c: Claims): Promise<string> {
  const { aud, iss, exp, key, ...claims } = c;
  return new SignJWT({ email: 'Porteur@example.com', email_verified: true, ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(iss ?? 'https://accounts.google.com')
    .setAudience(aud ?? CLIENT)
    .setSubject('google-sub')
    .setIssuedAt()
    .setExpirationTime(exp ?? '10m')
    .sign(key ?? privateKey);
}

/** The whole way there and back, with one thing changed. */
async function goThrough(claims: Claims = {}, back: { state?: string; cookie?: string } = {}) {
  const trip = startGoogle()!;
  const url = new URL(trip.url);
  const nonce = url.searchParams.get('nonce')!;
  const exchange = vi.fn(async () => idToken({ nonce, ...claims }));
  const result = await finishGoogle(
    {
      code: 'one-time-code',
      state: back.state ?? url.searchParams.get('state')!,
      cookie: back.cookie ?? trip.cookie,
    },
    { exchange, jwks },
  );
  return { result, exchange, url };
}

describe('leaving for Google', () => {
  it('asks for the address only, lets one choose the account, and comes back here', () => {
    const url = new URL(startGoogle()!.url);
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('scope')).toBe('openid email');
    expect(url.searchParams.get('prompt')).toBe('select_account');
    expect(url.searchParams.get('client_id')).toBe(CLIENT);
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://noidue.example/api/console/google/callback',
    );
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.toString()).not.toContain('secret');
  });

  it('is never the same trip twice', () => {
    const [a, b] = [startGoogle()!, startGoogle()!];
    expect(a.cookie).not.toBe(b.cookie);
    for (const name of ['state', 'nonce', 'code_challenge'])
      expect(new URL(a.url).searchParams.get(name)).not.toBe(new URL(b.url).searchParams.get(name));
  });

  it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'APP_URL'])(
    'does not exist without %s',
    (name) => {
      vi.stubEnv(name, '');
      expect(googleReady()).toBe(false);
      expect(startGoogle()).toBeNull();
    },
  );
});

describe('coming back', () => {
  it('gives the verified address', async () => {
    const { result, exchange } = await goThrough();
    expect(result).toEqual({ ok: true, email: 'Porteur@example.com' });
    expect(exchange).toHaveBeenCalledTimes(1);
  });

  it('a link made by somebody else is not opened, and its code is not used', async () => {
    for (const back of [{ state: 'other' }, { cookie: '' }, { cookie: 'a.b' }, { state: '' }]) {
      const { result, exchange } = await goThrough({}, back);
      expect(result).toEqual({ ok: false, reason: 'RETRY' });
      expect(exchange).not.toHaveBeenCalled();
    }
  });

  it('an answer made for another trip is refused', async () => {
    expect((await goThrough({ nonce: 'other' })).result).toEqual({ ok: false, reason: 'RETRY' });
  });

  it.each([
    ['another site', { aud: 'other.apps.googleusercontent.com' }],
    ['another issuer', { iss: 'https://evil.example' }],
    ['yesterday', { exp: '-1m' }],
  ])('a token made for %s is refused', async (_name, claims) => {
    expect((await goThrough(claims)).result).toEqual({ ok: false, reason: 'RETRY' });
  });

  it('a token that Google did not sign is refused', async () => {
    expect((await goThrough({ key: strangerKey })).result).toEqual({ ok: false, reason: 'RETRY' });
  });

  it('an address Google has not verified opens nothing', async () => {
    for (const email_verified of [false, undefined, 'false', 1])
      expect((await goThrough({ email_verified })).result).toEqual({
        ok: false,
        reason: 'REFUSED',
      });
    expect((await goThrough({ email: 42 })).result).toEqual({ ok: false, reason: 'REFUSED' });
  });
});

describe('when Google does not answer', () => {
  const back = async () => {
    const trip = startGoogle()!;
    const state = new URL(trip.url).searchParams.get('state')!;
    return {
      code: 'c',
      state,
      cookie: trip.cookie,
      nonce: new URL(trip.url).searchParams.get('nonce')!,
    };
  };

  it('says so, instead of refusing the person', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed');
    });
    expect(await finishGoogle(await back())).toEqual({ ok: false, reason: 'UNAVAILABLE' });
  });

  it('nor when only its keys are missing', async () => {
    const trip = await back();
    const down: JWTVerifyGetKey = async () => {
      throw new TypeError('fetch failed');
    };
    const exchange = async () => idToken({ nonce: trip.nonce });
    expect(await finishGoogle(trip, { exchange, jwks: down })).toEqual({
      ok: false,
      reason: 'UNAVAILABLE',
    });
  });

  it('a code already used is a new trip, not a breakdown', async () => {
    vi.stubGlobal(
      'fetch',
      async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }),
    );
    expect(await finishGoogle(await back())).toEqual({ ok: false, reason: 'RETRY' });
  });
});
