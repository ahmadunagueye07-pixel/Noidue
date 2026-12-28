// GET /api/couple — l'espace couple de l'appelant (404 NO_COUPLE sinon).
// POST /api/couple — crée l'espace (idempotent : renvoie l'existant).
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { createCouple, getCoupleState } from '@/lib/server/noidue/couple';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError } from '@/lib/server/noidue/http';

export const GET = coupleRoute(async (_req, userId) => {
  const state = await getCoupleState(userId);
  return state ? NextResponse.json(state) : apiError('NO_COUPLE', 404);
});

export const POST = coupleRoute(async (_req, userId) =>
  NextResponse.json(await createCouple(userId)),
);
