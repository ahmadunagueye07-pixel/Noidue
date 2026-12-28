// POST /api/couple/dates — « Le vostre date » : une date du couple (titre et
// `MM-DD`, ou `YYYY-MM-DD` si l'on connaît l'année). Renvoie l'état du couple.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addCoupleDate } from '@/lib/server/noidue/couple-dates';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({
  title: z.string().max(200),
  date: z.string().max(10),
  clientId: z.string().uuid().optional(),
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await addCoupleDate(userId, body), { status: 201 });
});
