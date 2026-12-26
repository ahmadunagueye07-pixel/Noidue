// POST /api/couple/join — rejoindre l'espace de son partenaire avec son code.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { joinCouple } from '@/lib/server/noidue/couple';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { takeJoinAttempt } from '@/lib/server/noidue/join-limit';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';

const Body = z.object({ code: z.string().min(1).max(200) });

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const attempt = await takeJoinAttempt(req, userId);
  if (attempt.limited) return apiError('TOO_MANY_ATTEMPTS', 429);
  const state = await joinCouple(userId, body.code);
  await attempt.refund();
  await sendPendingSoon(); // « {nome} è con te » : à qui attendait, tout de suite
  return NextResponse.json(state);
});
