// PUT    /api/me/cycle — « Condividi con … » : dernier début et durée, avec
//        consentement explicite ; le partenaire ne voit que le prochain début.
// DELETE /api/me/cycle — « di nuovo solo tuo » : plus rien sur le serveur.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { shareCycle, unshareCycle } from '@/lib/server/noidue/cycle';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({
  lastStart: z.string().max(10),
  length: z.number().int(),
  consent: z.literal(true),
});

export const PUT = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  await shareCycle(userId, { lastStart: body.lastStart, length: body.length });
  return new NextResponse(null, { status: 204 });
});

export const DELETE = coupleRoute(async (_req, userId) => {
  await unshareCycle(userId);
  return new NextResponse(null, { status: 204 });
});
