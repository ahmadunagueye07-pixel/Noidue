import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { prismaMock } from '@/test-utils/prisma-mock';
import {
  SignJWT,
  createLocalJWKSet,
  errors,
  exportJWK,
  generateKeyPair,
  type JWTVerifyGetKey,
} from 'jose';
import { verifyToken, verifyRefreshToken } from '@/lib/server/auth';
import { MobileAuthError, signInMobile, verifyIdToken } from './mobile-auth';

let privateKey: CryptoKey;
let jwks: JWTVerifyGetKey;

beforeAll(async () => {
  const kp = await generateKeyPair('RS256', { extractable: true });
  privateKey = kp.privateKey as CryptoKey;
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'k1', alg: 'RS256' };
  jwks = createLocalJWKSet({ keys: [jwk] });
});

beforeEach(() => {
  process.env.APPLE_BUNDLE_ID = 'app.noidue';
  process.env.GOOGLE_MOBILE_CLIENT_IDS = 'ios-client.apps.googleusercontent.com,android-client';
});

async function token(
  claims: Record<string, unknown>,
  opts: { iss: string; aud: string; exp?: string },
) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(opts.iss)
    .setAudience(opts.aud)
    .setSubject('provider-sub-1')
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '10m')
    .sign(privateKey);
}

describe('verifyIdToken', () => {
  it('accepts a valid Apple token', async () => {
    const t = await token(
      { email: 'giulia@privaterelay.appleid.com', email_verified: 'true' },
      { iss: 'https://appleid.apple.com', aud: 'app.noidue' },
    );
    await expect(verifyIdToken('apple', t, { jwks })).resolves.toEqual({
      sub: 'provider-sub-1',
      email: 'giulia@privaterelay.appleid.com',
      emailVerified: true,
    });
  });

  it('rejects an Apple token for another app', async () => {
    const t = await token(
      { email: 'x@y.it' },
      { iss: 'https://appleid.apple.com', aud: 'other.app' },
    );
    await expect(verifyIdToken('apple', t, { jwks })).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });
  });

  it('rejects an expired token', async () => {
    const t = await token(
      { email: 'x@y.it' },
      { iss: 'https://appleid.apple.com', aud: 'app.noidue', exp: '-1m' },
    );
    await expect(verifyIdToken('apple', t, { jwks })).rejects.toBeInstanceOf(MobileAuthError);
  });

  it('accepts any configured Google client id and reports unverified email', async () => {
    const t = await token(
      { email: 'marco@gmail.com', email_verified: false, given_name: 'Marco' },
      { iss: 'https://accounts.google.com', aud: 'android-client' },
    );
    await expect(verifyIdToken('google', t, { jwks })).resolves.toEqual({
      sub: 'provider-sub-1',
      email: 'marco@gmail.com',
      emailVerified: false,
      name: 'Marco',
    });
  });

  it('the keys of the provider do not answer: a breakdown, not a wrong token', async () => {
    const t = await token(
      { email: 'x@y.it' },
      { iss: 'https://accounts.google.com', aud: 'android-client' },
    );
    for (const cause of [new errors.JWKSTimeout(), new TypeError('fetch failed')]) {
      const silent: JWTVerifyGetKey = () => Promise.reject(cause);
      await expect(verifyIdToken('google', t, { jwks: silent })).rejects.toMatchObject({
        code: 'PROVIDER_UNAVAILABLE',
      });
    }
    const unknownKey: JWTVerifyGetKey = () => Promise.reject(new errors.JWKSNoMatchingKey());
    await expect(verifyIdToken('google', t, { jwks: unknownKey })).rejects.toMatchObject({
      code: 'INVALID_TOKEN',
    });
  });

  it('refuses when the provider is not configured', async () => {
    delete process.env.APPLE_BUNDLE_ID;
    await expect(verifyIdToken('apple', 'x', { jwks })).rejects.toMatchObject({
      code: 'PROVIDER_NOT_CONFIGURED',
    });
  });
});

describe('signInMobile', () => {
  const identity = { sub: 'g-1', email: 'Marco@Gmail.com', emailVerified: true, name: 'Marco' };

  it('refuses an unverified email', async () => {
    await expect(
      signInMobile({ ...identity, emailVerified: false }, 'google'),
    ).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
  });

  it('returns the linked user when the provider account is known (no duplicate)', async () => {
    prismaMock.oAuthAccount.findUnique.mockResolvedValue({
      userId: 'u1',
      user: {
        id: 'u1',
        email: 'marco@gmail.com',
        tokenVersion: 2,
        firstName: 'Marco',
        status: 'ACTIVE',
      },
    } as never);
    const s = await signInMobile(identity, 'google');
    expect(prismaMock.user.create).not.toHaveBeenCalled();
    expect(s.user).toEqual({ id: 'u1', firstName: 'Marco' });
    expect((await verifyToken(s.accessToken))?.sub).toBe('u1');
    expect(await verifyRefreshToken(s.refreshToken)).toEqual({ sub: 'u1', tokenVersion: 2 });
  });

  it('links to an existing user with the same email', async () => {
    prismaMock.oAuthAccount.findUnique.mockResolvedValue(null);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'u2',
      email: 'marco@gmail.com',
      tokenVersion: 0,
      firstName: null,
      status: 'ACTIVE',
    } as never);
    prismaMock.user.update.mockResolvedValue({
      id: 'u2',
      email: 'marco@gmail.com',
      tokenVersion: 0,
      firstName: 'Marco',
      status: 'ACTIVE',
    } as never);
    const s = await signInMobile(identity, 'google');
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 'marco@gmail.com' } }),
    );
    expect(prismaMock.oAuthAccount.create).toHaveBeenCalledWith({
      data: { userId: 'u2', provider: 'google', providerAccountId: 'g-1' },
    });
    expect(s.user.firstName).toBe('Marco');
  });

  it('creates a verified user on first sign-in', async () => {
    prismaMock.oAuthAccount.findUnique.mockResolvedValue(null);
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue({
      id: 'u3',
      email: 'marco@gmail.com',
      tokenVersion: 0,
      firstName: 'Marco',
      status: 'ACTIVE',
    } as never);
    await signInMobile(identity, 'google');
    const arg = prismaMock.user.create.mock.calls[0]![0] as { data: Record<string, unknown> };
    expect(arg.data.email).toBe('marco@gmail.com');
    expect(arg.data.firstName).toBe('Marco');
    expect(arg.data.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it("double tap on first sign-in: the losing request returns the winner's session", async () => {
    prismaMock.oAuthAccount.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      user: {
        id: 'u4',
        email: 'marco@gmail.com',
        tokenVersion: 0,
        firstName: 'Marco',
        status: 'ACTIVE',
      },
    } as never);
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: '5' }),
    );
    const s = await signInMobile(identity, 'google');
    expect(s.user).toEqual({ id: 'u4', firstName: 'Marco' });
  });

  it('refuses a suspended account', async () => {
    prismaMock.oAuthAccount.findUnique.mockResolvedValue({
      userId: 'u1',
      user: { id: 'u1', email: 'a@b.it', tokenVersion: 0, firstName: null, status: 'SUSPENDED' },
    } as never);
    await expect(signInMobile(identity, 'google')).rejects.toMatchObject({
      code: 'ACCOUNT_SUSPENDED',
    });
  });
});
