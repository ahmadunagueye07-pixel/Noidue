// PATCH /api/me/profile — prénom affiché et verrou Face ID.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/server/prisma';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { authUserId } from '@/lib/server/noidue/route-auth';

const Body = z.object({
  firstName: z.string().trim().min(1).max(40).optional(),
  lockEnabled: z.boolean().optional(),
});

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const ctx = makeRequestContext(req.headers);
  return withRequestContext(ctx, async () => {
    const userId = await authUserId(req);
    if (userId instanceof NextResponse) return userId;
    const body = await readBody(req, Body);
    if (!body) return apiError('INVALID_INPUT', 400);
    const data: { firstName?: string; lockEnabled?: boolean } = {};
    if (body.firstName !== undefined) data.firstName = body.firstName;
    if (body.lockEnabled !== undefined) data.lockEnabled = body.lockEnabled;
    const user = await prisma.user.update({
      where: { id: userId },
      data,
      select: { firstName: true, lockEnabled: true },
    });
    return NextResponse.json(user, { status: 200 });
  });
}
