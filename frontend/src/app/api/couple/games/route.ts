// GET /api/couple/games — Giochi : catalogue (Premium voilé), joués aujourd'hui,
// parties en cours, sfida della settimana.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { buildGiochi } from '@/lib/server/noidue/games';

export const GET = coupleRoute(async (_req, userId) =>
  NextResponse.json(await buildGiochi(userId), { headers: { 'cache-control': 'no-store' } }),
);
