// POST /api/mobile/auth/refresh — rotation des jetons de l'app mobile.
// Même règles que /api/auth/refresh (tokenVersion, compte suspendu,
// single-flight), mais le refresh token voyage dans le corps JSON.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { verifyRefreshToken } from '@/lib/server/auth';
import { acquireRefreshLock } from '@/lib/server/auth/refresh-lock';
import { prisma } from '@/lib/server/prisma';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { MobileAuthError, issueSession } from '@/lib/server/noidue/mobile-auth';

const Body = z.object({ refreshToken: z.string().min(1).max(4096) });

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ctx = makeRequestContext(req.headers);
  return withRequestContext(ctx, async () => {
    const body = await readBody(req, Body);
    if (!body) return apiError('INVALID_INPUT', 400);
    const payload = await verifyRefreshToken(body.refreshToken);
    if (!payload) return apiError('INVALID_REFRESH', 401);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, tokenVersion: true, firstName: true, status: true },
    });
    // Only said to who holds a token signed for this account: the app then
    // knows that a deletion whose answer was lost did go through.
    if (!user) return apiError('ACCOUNT_GONE', 401);
    if (user.tokenVersion !== payload.tokenVersion) return apiError('INVALID_REFRESH', 401);
    const release = await acquireRefreshLock(user.id);
    if (!release) return apiError('CONFLICT', 409);
    try {
      return NextResponse.json(await issueSession(user), { status: 200 });
    } catch (err) {
      if (err instanceof MobileAuthError) return apiError(err.code, 403);
      throw err;
    } finally {
      await release();
    }
  });
}
