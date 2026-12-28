// PATCH  /api/couple/dates/[id] — titre et/ou date.
// DELETE /api/couple/dates/[id] — la date.
// Les deux renvoient l'état du couple ; une date d'un autre couple répond 404.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { deleteCoupleDate, updateCoupleDate } from '@/lib/server/noidue/couple-dates';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Patch = z.object({
  title: z.string().max(200).optional(),
  date: z.string().max(10).optional(),
});

export const PATCH = coupleRoute<{ id: string }>(async (req, userId, { id }) => {
  const body = await readBody(req, Patch);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await updateCoupleDate(userId, id, body));
});

export const DELETE = coupleRoute<{ id: string }>(async (_req, userId, { id }) => {
  return NextResponse.json(await deleteCoupleDate(userId, id));
});
