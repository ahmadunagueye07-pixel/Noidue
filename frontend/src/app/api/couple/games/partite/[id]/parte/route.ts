// POST /api/couple/games/partite/[id]/parte — ma part entière, scellée. La
// renvoyer (réseau lent, double appui) ne change rien : la première reste.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { PARTITA_LIMITS, playPartita } from '@/lib/server/noidue/partite';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';

// Sizes only: what each game asks for is checked by the game itself.
const Body = z.object({
  choices: z.array(z.number().int()).max(20).optional(),
  texts: z.array(z.string().max(2000)).max(3).optional(),
  lie: z.number().int().optional(),
  drawing: z
    .array(z.array(z.number().int()).max(PARTITA_LIMITS.numbers))
    .max(PARTITA_LIMITS.strokes)
    .optional(),
});

export const POST = coupleRoute<{ id: string }>(async (req, userId, { id }) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const partita = await playPartita(userId, id, body);
  await sendPendingSoon();
  return NextResponse.json(partita, { headers: { 'cache-control': 'no-store' } });
});
