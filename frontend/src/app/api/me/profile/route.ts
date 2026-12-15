// GET   /api/me/profile — prénom, verrou, avvisi et météo du matin.
// PATCH /api/me/profile — les mêmes réglages, chacun facultatif.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/server/prisma';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { authUserId } from '@/lib/server/noidue/route-auth';

/** The morning weather leaves between 05:00 and 12:00, in the couple's time zone. */
const MORNING = /^(0[5-9]|1[01]):[0-5]\d$|^12:00$/;

const Body = z.object({
  firstName: z.string().trim().min(1).max(40).optional(),
  lockEnabled: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
  morningMoodTime: z.string().regex(MORNING).nullable().optional(),
});

const PROFILE = {
  firstName: true,
  lockEnabled: true,
  notificationsEnabled: true,
  morningMoodTime: true,
} as const;

export async function GET(req: NextRequest): Promise<NextResponse> {
  const ctx = makeRequestContext(req.headers);
  return withRequestContext(ctx, async () => {
    const userId = await authUserId(req);
    if (userId instanceof NextResponse) return userId;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: PROFILE });
    if (!user) return apiError('NOT_FOUND', 404);
    return NextResponse.json(user);
  });
}

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const ctx = makeRequestContext(req.headers);
  return withRequestContext(ctx, async () => {
    const userId = await authUserId(req);
    if (userId instanceof NextResponse) return userId;
    const body = await readBody(req, Body);
    if (!body) return apiError('INVALID_INPUT', 400);
    const data: {
      firstName?: string;
      lockEnabled?: boolean;
      notificationsEnabled?: boolean;
      morningMoodTime?: string | null;
    } = {};
    if (body.firstName !== undefined) data.firstName = body.firstName;
    if (body.lockEnabled !== undefined) data.lockEnabled = body.lockEnabled;
    if (body.notificationsEnabled !== undefined)
      data.notificationsEnabled = body.notificationsEnabled;
    if (body.morningMoodTime !== undefined) data.morningMoodTime = body.morningMoodTime;
    const user = await prisma.user.update({ where: { id: userId }, data, select: PROFILE });
    return NextResponse.json(user, { status: 200 });
  });
}
