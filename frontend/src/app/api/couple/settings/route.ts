// PATCH /api/couple/settings — heure du rituel (ce soir ou demain, le
// partenaire est prévenu), fuseau, « Insieme da » et ville du couple.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { updateSettings } from '@/lib/server/noidue/couple';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({
  ritualTime: z.string().optional(),
  timezone: z.string().max(64).optional(),
  since: z.string().max(10).nullish(),
  city: z.string().max(80).nullish(),
});

export const PATCH = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await updateSettings(userId, body));
});
