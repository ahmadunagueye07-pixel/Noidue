// POST /api/couple/mood — « Come stai, oggi? » : pose ou change mon humeur.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { setMood } from '@/lib/server/noidue/mood';

const Body = z.object({
  value: z.string(),
  clientId: z.string().uuid(),
  // Moment du choix sur le téléphone (envoi retardé hors ligne).
  at: z.iso.datetime().optional(),
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const block = await setMood(userId, body);
  await sendPendingSoon();
  return NextResponse.json(block, {
    headers: { 'cache-control': 'no-store' },
  });
});
