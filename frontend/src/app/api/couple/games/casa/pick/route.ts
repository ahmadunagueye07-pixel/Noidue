// POST /api/couple/games/casa/pick — mon choix pour une pièce, scellé.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { pickCasa } from '@/lib/server/noidue/games';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({
  sessionId: z.string().min(1).max(40),
  round: z.number().int().min(0).max(9),
  choice: z.number().int().min(0).max(9),
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await pickCasa(userId, body), {
    headers: { 'cache-control': 'no-store' },
  });
});
