// POST /api/couple/mood — « Come stai, oggi? » : pose ou change mon humeur.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { setMood } from '@/lib/server/noidue/mood';

const Body = z.object({ value: z.string(), clientId: z.string().uuid() });

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await setMood(userId, body), {
    headers: { 'cache-control': 'no-store' },
  });
});
