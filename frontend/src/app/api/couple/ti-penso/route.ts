// POST /api/couple/ti-penso — un cœur et une vibration chez le partenaire.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';
import { sendTiPenso } from '@/lib/server/noidue/mood';

export const POST = coupleRoute(async (_req, userId) => {
  await sendTiPenso(userId);
  await sendPendingSoon();
  return new NextResponse(null, { status: 204 });
});
