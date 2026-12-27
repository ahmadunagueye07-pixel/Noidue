import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prismaMock } from '@/test-utils/prisma-mock';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server/auth/refresh-lock', () => ({ acquireRefreshLock: vi.fn() }));
vi.mock('@/lib/server/noidue/apple-revoke', () => ({ exchangeAppleCode: vi.fn() }));
vi.mock('@/lib/server/noidue/mobile-auth', async () => {
  const actual = await vi.importActual<typeof import('@/lib/server/noidue/mobile-auth')>(
    '@/lib/server/noidue/mobile-auth',
  );
  return { ...actual, verifyIdToken: vi.fn() };
});

vi.mock('@/lib/server/noidue/admin/alerts', () => ({ noteAlert: vi.fn(async () => undefined) }));
vi.mock('@/lib/server/noidue/admin/counters', () => ({ bump: vi.fn(async () => undefined) }));

import { acquireRefreshLock } from '@/lib/server/auth/refresh-lock';
import { noteAlert } from '@/lib/server/noidue/admin/alerts';
import { createRefreshToken, verifyToken } from '@/lib/server/auth';
import { exchangeAppleCode } from '@/lib/server/noidue/apple-revoke';
import { MobileAuthError, verifyIdToken } from '@/lib/server/noidue/mobile-auth';
import { POST as apple } from './apple/route';
import { POST as google } from './google/route';
import { POST as dev } from './dev/route';
import { POST as refresh } from './refresh/route';

function req(path: string, body: unknown): NextRequest {
  return new NextRequest(`https://test/api/mobile/auth/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': 'mobile' },
    body: JSON.stringify(body),
  });
}

const user = {
  id: 'u1',
  email: 'giulia@x.it',
  tokenVersion: 0,
  firstName: 'Giulia',
  status: 'ACTIVE',
};

beforeEach(() => {
  vi.mocked(verifyIdToken).mockReset();
  vi.mocked(acquireRefreshLock).mockResolvedValue(vi.fn().mockResolvedValue(undefined));
  vi.unstubAllEnvs();
});

describe('POST /api/mobile/auth/apple|google', () => {
  it('the keys of Google do not answer: 503, and the owner is told; a wrong token: 401, no one is', async () => {
    vi.mocked(noteAlert).mockClear();
    vi.mocked(verifyIdToken).mockRejectedValueOnce(new MobileAuthError('INVALID_TOKEN'));
    expect((await google(req('google', { idToken: 'tok' }))).status).toBe(401);
    vi.mocked(verifyIdToken).mockRejectedValueOnce(new MobileAuthError('PROVIDER_UNAVAILABLE'));
    const res = await google(req('google', { idToken: 'tok' }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'PROVIDER_UNAVAILABLE' });
    await vi.waitFor(() =>
      expect(noteAlert).toHaveBeenCalledExactlyOnceWith('provider', { provider: 'google' }, {}),
    );
  });

  it('returns a session for a valid Apple token', async () => {
    vi.mocked(verifyIdToken).mockResolvedValue({
      sub: 'a1',
      email: 'giulia@x.it',
      emailVerified: true,
    });
    prismaMock.oAuthAccount.findUnique.mockResolvedValue({ userId: 'u1', user } as never);
    const res = await apple(req('apple', { idToken: 'tok', firstName: 'Giulia' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect((await verifyToken(body.accessToken))?.sub).toBe('u1');
    expect(body.user).toEqual({ id: 'u1', firstName: 'Giulia' });
  });

  it('Apple: keeps the encrypted token from the one-time code, for revocation at deletion', async () => {
    vi.mocked(verifyIdToken).mockResolvedValue({ sub: 'a1', email: 'g@x.it', emailVerified: true });
    prismaMock.oAuthAccount.findUnique.mockResolvedValue({ userId: 'u1', user } as never);
    vi.mocked(exchangeAppleCode).mockResolvedValue('iv:tag:data');
    const res = await apple(req('apple', { idToken: 'tok', authorizationCode: 'c0de' }));
    expect(res.status).toBe(200);
    expect(exchangeAppleCode).toHaveBeenCalledWith('c0de');
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { appleRefreshToken: 'iv:tag:data' },
    });
  });

  it('Apple: a failed exchange never blocks the sign-in', async () => {
    vi.mocked(verifyIdToken).mockResolvedValue({ sub: 'a1', email: 'g@x.it', emailVerified: true });
    prismaMock.oAuthAccount.findUnique.mockResolvedValue({ userId: 'u1', user } as never);
    vi.mocked(exchangeAppleCode).mockResolvedValue(null);
    const res = await apple(req('apple', { idToken: 'tok', authorizationCode: 'c0de' }));
    expect(res.status).toBe(200);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it('403 EMAIL_NOT_VERIFIED for an unverified Google email', async () => {
    vi.mocked(verifyIdToken).mockResolvedValue({
      sub: 'g1',
      email: 'm@x.it',
      emailVerified: false,
    });
    const res = await google(req('google', { idToken: 'tok' }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'EMAIL_NOT_VERIFIED' });
  });

  it('401 INVALID_TOKEN for a bad token', async () => {
    vi.mocked(verifyIdToken).mockRejectedValue(new MobileAuthError('INVALID_TOKEN'));
    const res = await google(req('google', { idToken: 'bad' }));
    expect(res.status).toBe(401);
  });

  it('404 when the provider is not configured', async () => {
    vi.mocked(verifyIdToken).mockRejectedValue(new MobileAuthError('PROVIDER_NOT_CONFIGURED'));
    expect((await apple(req('apple', { idToken: 'x' }))).status).toBe(404);
  });

  it('400 INVALID_INPUT without idToken', async () => {
    const res = await apple(req('apple', {}));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'INVALID_INPUT' });
  });
});

describe('POST /api/mobile/auth/dev', () => {
  it('404 when NOIDUE_DEV_LOGIN is off', async () => {
    vi.stubEnv('NOIDUE_DEV_LOGIN', '');
    expect((await dev(req('dev', { firstName: 'Giulia' }))).status).toBe(404);
  });

  it('404 in production even when the flag is on', async () => {
    vi.stubEnv('NOIDUE_DEV_LOGIN', '1');
    vi.stubEnv('NODE_ENV', 'production');
    expect((await dev(req('dev', { firstName: 'Giulia' }))).status).toBe(404);
  });

  it('signs in a test user by first name', async () => {
    vi.stubEnv('NOIDUE_DEV_LOGIN', '1');
    prismaMock.user.upsert.mockResolvedValue(user as never);
    const res = await dev(req('dev', { firstName: 'Giulia' }));
    expect(res.status).toBe(200);
    expect(prismaMock.user.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 'dev+giulia@noidue.test' } }),
    );
    expect((await res.json()).accessToken).toEqual(expect.any(String));
  });

  describe('on the online test server (Vercel preview, its own database)', () => {
    beforeEach(() => {
      vi.stubEnv('NOIDUE_DEV_LOGIN', '1');
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('VERCEL_ENV', 'preview');
      vi.stubEnv('NOIDUE_DEV_LOGIN_CODE', 'ROSA-7Q4K-M2XD');
    });

    it('a missing or wrong test code is refused, and nobody is created', async () => {
      for (const body of [
        { firstName: 'Giulia' },
        { firstName: 'Giulia', code: 'ROSA-7Q4K-M2XE' },
        { firstName: 'Giulia', code: '' },
      ]) {
        const res = await dev(req('dev', body));
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ error: 'TEST_CODE_INVALID' });
      }
      expect(prismaMock.user.upsert).not.toHaveBeenCalled();
    });

    it('the right code signs in, typed in lower case with spaces', async () => {
      prismaMock.user.upsert.mockResolvedValue(user as never);
      const res = await dev(req('dev', { firstName: 'Giulia', code: 'rosa 7q4k m2xd' }));
      expect(res.status).toBe(200);
      expect(prismaMock.user.upsert).toHaveBeenCalledTimes(1);
    });

    it('without a test code configured, the test server stays shut', async () => {
      vi.stubEnv('NOIDUE_DEV_LOGIN_CODE', '');
      const res = await dev(req('dev', { firstName: 'Giulia', code: '' }));
      expect(res.status).toBe(404);
    });

    it('a production deployment never opens it, even with the flag and the code', async () => {
      vi.stubEnv('VERCEL_ENV', 'production');
      const res = await dev(req('dev', { firstName: 'Giulia', code: 'ROSA-7Q4K-M2XD' }));
      expect(res.status).toBe(404);
      expect(prismaMock.user.upsert).not.toHaveBeenCalled();
    });
  });
});

describe('POST /api/mobile/auth/refresh', () => {
  it('rotates a valid refresh token', async () => {
    prismaMock.user.findUnique.mockResolvedValue(user as never);
    const res = await refresh(req('refresh', { refreshToken: await createRefreshToken('u1', 0) }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.accessToken).toEqual(expect.any(String));
    expect(body.refreshToken).toEqual(expect.any(String));
  });

  it('401 INVALID_REFRESH when tokenVersion changed', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ ...user, tokenVersion: 3 } as never);
    const res = await refresh(req('refresh', { refreshToken: await createRefreshToken('u1', 0) }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'INVALID_REFRESH' });
  });

  it('401 ACCOUNT_GONE when the account was erased since: the app can say so', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    const res = await refresh(req('refresh', { refreshToken: await createRefreshToken('u1', 0) }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'ACCOUNT_GONE' });
  });

  it('401 INVALID_REFRESH for garbage', async () => {
    const res = await refresh(req('refresh', { refreshToken: 'nope' }));
    expect(res.status).toBe(401);
  });

  it('409 CONFLICT when another refresh is in flight', async () => {
    prismaMock.user.findUnique.mockResolvedValue(user as never);
    vi.mocked(acquireRefreshLock).mockResolvedValue(null);
    const res = await refresh(req('refresh', { refreshToken: await createRefreshToken('u1', 0) }));
    expect(res.status).toBe(409);
  });
});
