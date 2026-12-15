// Corps commun des routes POST /api/mobile/auth/{apple,google}.
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { prisma } from '@/lib/server/prisma';
import { exchangeAppleCode } from './apple-revoke';
import { apiError, readBody } from './http';
import { MobileAuthError, signInMobile, verifyIdToken, type MobileProvider } from './mobile-auth';

const Body = z.object({
  idToken: z.string().min(1).max(8192),
  firstName: z.string().trim().min(1).max(40).optional(),
  /** Apple only: one-time code, exchanged for the token revoked at deletion. */
  authorizationCode: z.string().min(1).max(2048).optional(),
});

const STATUS: Record<MobileAuthError['code'], number> = {
  INVALID_TOKEN: 401,
  PROVIDER_NOT_CONFIGURED: 404,
  EMAIL_NOT_VERIFIED: 403,
  ACCOUNT_SUSPENDED: 403,
};

/** Best effort: a sign-in never fails because Apple's token endpoint did. */
async function keepAppleToken(userId: string, code: string): Promise<void> {
  const stored = await exchangeAppleCode(code);
  if (stored)
    await prisma.user.update({ where: { id: userId }, data: { appleRefreshToken: stored } });
}

export function providerSignIn(provider: MobileProvider) {
  return async function POST(req: NextRequest): Promise<NextResponse> {
    const ctx = makeRequestContext(req.headers);
    return withRequestContext(ctx, async () => {
      const body = await readBody(req, Body);
      if (!body) return apiError('INVALID_INPUT', 400);
      try {
        const identity = await verifyIdToken(provider, body.idToken);
        const session = await signInMobile(identity, provider, body.firstName);
        if (provider === 'apple' && body.authorizationCode)
          await keepAppleToken(session.user.id, body.authorizationCode);
        return NextResponse.json(session, { status: 200 });
      } catch (err) {
        if (err instanceof MobileAuthError) return apiError(err.code, STATUS[err.code]);
        throw err;
      }
    });
  };
}
