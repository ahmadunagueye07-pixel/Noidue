// POST /api/me/sign-out — « Esci dall'account » (et la sortie forcée du
// verrou) : ce compte ne reçoit plus de notifications, et chaque jeton déjà
// émis cesse de valoir (tokenVersion), y compris le refresh token gardé sur un
// téléphone. Le compte se reconnecte avec Apple ou Google, comme la première fois.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { makeRequestContext, withRequestContext } from '@/lib/server/observability/request-context';
import { authUserId } from '@/lib/server/noidue/route-auth';

export async function POST(req: NextRequest): Promise<NextResponse> {
  const ctx = makeRequestContext(req.headers);
  return withRequestContext(ctx, async () => {
    const userId = await authUserId(req);
    if (userId instanceof NextResponse) return userId;
    await prisma.user.updateMany({
      where: { id: userId },
      data: { pushToken: null, tokenVersion: { increment: 1 } },
    });
    return new NextResponse(null, { status: 204 });
  });
}
