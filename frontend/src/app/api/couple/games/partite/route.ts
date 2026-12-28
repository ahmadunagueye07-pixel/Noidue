// POST /api/couple/games/partite { gameId, again? } — « Iniziamo » : la partie
// en cours, ou une nouvelle. `again` = d'autres cartes (jeux à un seul téléphone).
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { startPartita } from '@/lib/server/noidue/partite';

const Body = z.object({ gameId: z.string().min(1).max(40), again: z.boolean().optional() });

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const { gameId, again } = body;
  return NextResponse.json(await startPartita(userId, gameId, { again }), {
    headers: { 'cache-control': 'no-store' },
  });
});
