import { generateKeyPairSync } from 'node:crypto';
import { decodeProtectedHeader, decodeJwt } from 'jose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encrypt, generateKey } from '@/lib/server/crypto';
import { exchangeAppleCode, isAppleRevocationConfigured, revokeAppleToken } from './apple-revoke';

const DATA_KEY = generateKey();
const PRIVATE_KEY = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  .privateKey.export({ type: 'pkcs8', format: 'pem' })
  .toString();

function configure(): void {
  vi.stubEnv('APPLE_TEAM_ID', 'TEAM123456');
  vi.stubEnv('APPLE_KEY_ID', 'KEY1234567');
  vi.stubEnv('APPLE_PRIVATE_KEY', PRIVATE_KEY.replace(/\n/g, '\\n'));
  vi.stubEnv('APPLE_BUNDLE_ID', 'app.noidue');
  vi.stubEnv('NOIDUE_DATA_KEY', DATA_KEY);
}

afterEach(() => vi.unstubAllEnvs());

describe('Sign in with Apple revocation', () => {
  it('does nothing without the Apple keys', async () => {
    vi.stubEnv('APPLE_TEAM_ID', '');
    const fetch = vi.fn();
    expect(isAppleRevocationConfigured()).toBe(false);
    expect(await exchangeAppleCode('code', { fetch })).toBeNull();
    expect(await revokeAppleToken('x:y:z', { fetch })).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('exchanges the code and keeps the refresh token encrypted', async () => {
    configure();
    const fetch = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(JSON.stringify({ refresh_token: 'r-123', access_token: 'a' })),
    );
    const stored = await exchangeAppleCode('one-time-code', { fetch });
    expect(stored).not.toBeNull();
    expect(stored).not.toContain('r-123');
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://appleid.apple.com/auth/token');
    const body = new URLSearchParams(String(init?.body));
    expect(body.get('code')).toBe('one-time-code');
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('client_id')).toBe('app.noidue');
    const secret = body.get('client_secret')!;
    expect(decodeProtectedHeader(secret)).toMatchObject({ alg: 'ES256', kid: 'KEY1234567' });
    expect(decodeJwt(secret)).toMatchObject({
      iss: 'TEAM123456',
      sub: 'app.noidue',
      aud: 'https://appleid.apple.com',
    });
  });

  it('revokes the stored token with Apple', async () => {
    configure();
    const fetch = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) => new Response(null),
    );
    expect(await revokeAppleToken(encrypt('r-123', DATA_KEY), { fetch })).toBe(true);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://appleid.apple.com/auth/revoke');
    const body = new URLSearchParams(String(init?.body));
    expect(body.get('token')).toBe('r-123');
    expect(body.get('token_type_hint')).toBe('refresh_token');
  });

  it('a refusal or a network error is reported, never thrown', async () => {
    configure();
    const refused = vi.fn(async () => new Response('{}', { status: 400 }));
    expect(await exchangeAppleCode('bad', { fetch: refused })).toBeNull();
    expect(await revokeAppleToken(encrypt('r', DATA_KEY), { fetch: refused })).toBe(false);
    const down = vi.fn(async () => {
      throw new Error('offline');
    });
    expect(await revokeAppleToken(encrypt('r', DATA_KEY), { fetch: down })).toBe(false);
    expect(await revokeAppleToken('not-encrypted', { fetch: down })).toBe(false);
  });
});
