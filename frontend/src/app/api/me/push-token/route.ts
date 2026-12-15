// PUT /api/me/push-token — enregistre le jeton Expo du téléphone pour les
// notifications du rituel.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/server/prisma';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { authUserId } from '@/lib/server/noidue/route-auth';

const Body = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[[^\]]{10,200}\]$/) });

export async function PUT(req: NextRequest): Promise<NextResponse> {
  const ctx = makeRequestContext(req.headers);
  return withRequestContext(ctx, async () => {
    const userId = await authUserId(req);
    if (userId instanceof NextResponse) return userId;
    const body = await readBody(req, Body);
    if (!body) return apiError('INVALID_PUSH_TOKEN', 400);
    await prisma.user.update({ where: { id: userId }, data: { pushToken: body.token } });
    return new NextResponse(null, { status: 204 });
  });
}
