// PATCH /api/couple/settings — heure du rituel et fuseau du couple.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { updateSettings } from '@/lib/server/noidue/couple';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({ ritualTime: z.string().optional(), timezone: z.string().optional() });

export const PATCH = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const input: { ritualTime?: string; timezone?: string } = {};
  if (body.ritualTime !== undefined) input.ritualTime = body.ritualTime;
  if (body.timezone !== undefined) input.timezone = body.timezone;
  return NextResponse.json(await updateSettings(userId, input));
});
