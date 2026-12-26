// POST /api/couple/games/partite/[id]/scelta { choice } — le second temps : la
// bugia que j'ai trouvée, le desiderio que j'ai choisi.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { choosePartita } from '@/lib/server/noidue/partite';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';

const Body = z.object({ choice: z.number().int() });

export const POST = coupleRoute<{ id: string }>(async (req, userId, { id }) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const partita = await choosePartita(userId, id, body.choice);
  await sendPendingSoon();
  return NextResponse.json(partita, { headers: { 'cache-control': 'no-store' } });
});
