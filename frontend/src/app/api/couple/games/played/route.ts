// POST /api/couple/games/played — « Iniziamo » : le jeu compte comme joué aujourd'hui.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { markPlayed } from '@/lib/server/noidue/games';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({ gameId: z.string().min(1).max(40) });

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await markPlayed(userId, body.gameId), {
    headers: { 'cache-control': 'no-store' },
  });
});
