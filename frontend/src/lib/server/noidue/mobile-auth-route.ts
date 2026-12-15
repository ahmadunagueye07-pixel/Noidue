// Corps commun des routes POST /api/mobile/auth/{apple,google}.
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { apiError, readBody } from './http';
import { MobileAuthError, signInMobile, verifyIdToken, type MobileProvider } from './mobile-auth';

const Body = z.object({
  idToken: z.string().min(1).max(8192),
  firstName: z.string().trim().min(1).max(40).optional(),
});

const STATUS: Record<MobileAuthError['code'], number> = {
  INVALID_TOKEN: 401,
  PROVIDER_NOT_CONFIGURED: 404,
  EMAIL_NOT_VERIFIED: 403,
  ACCOUNT_SUSPENDED: 403,
};

export function providerSignIn(provider: MobileProvider) {
  return async function POST(req: NextRequest): Promise<NextResponse> {
    const ctx = makeRequestContext(req.headers);
    return withRequestContext(ctx, async () => {
      const body = await readBody(req, Body);
      if (!body) return apiError('INVALID_INPUT', 400);
      try {
        const identity = await verifyIdToken(provider, body.idToken);
        const session = await signInMobile(identity, provider, body.firstName);
        return NextResponse.json(session, { status: 200 });
      } catch (err) {
        if (err instanceof MobileAuthError) return apiError(err.code, STATUS[err.code]);
        throw err;
      }
    });
  };
}
