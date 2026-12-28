// POST /api/couple/games/sfida — « Fatto stasera, insieme » pour la sfida della settimana.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { markSfida } from '@/lib/server/noidue/games';

export const POST = coupleRoute(async (_req, userId) =>
  NextResponse.json(await markSfida(userId), { headers: { 'cache-control': 'no-store' } }),
);
