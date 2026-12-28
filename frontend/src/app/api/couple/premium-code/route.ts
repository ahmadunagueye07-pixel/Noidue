// POST /api/couple/premium-code — « Hai un codice? » : un code Premium de la
// bêta ouvre Premium aux deux, jusqu'au jour renvoyé.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { redeemCode } from '@/lib/server/noidue/admin/premium-codes';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { takeCodeTry } from '@/lib/server/noidue/join-limit';

const Body = z.object({ code: z.string().min(1).max(60) });

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const attempt = await takeCodeTry(req, userId);
  if (attempt.limited) return apiError('TOO_MANY_ATTEMPTS', 429);
  const result = await redeemCode(userId, body.code);
  await attempt.refund();
  return NextResponse.json(result);
});
