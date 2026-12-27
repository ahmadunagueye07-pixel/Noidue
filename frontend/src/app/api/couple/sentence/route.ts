// POST /api/couple/sentence — « La frase a metà » : scelle ma moitié de la
// phrase de la semaine (définitive), et rend la soirée telle qu'elle est.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';
import { buildToday } from '@/lib/server/noidue/ritual';
import { sealHalf } from '@/lib/server/noidue/sentence';

const Body = z.object({
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  text: z.string().max(500),
  clientId: z.string().uuid(),
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const { created } = await sealHalf(userId, body);
  if (created) await sendPendingSoon();
  return NextResponse.json(await buildToday(userId), {
    status: created ? 201 : 200,
    headers: { 'cache-control': 'no-store' },
  });
});
