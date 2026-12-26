// POST /api/couple/journey — « Fatta stasera, insieme » : l'étape du soir du
// parcours, pour les deux. Le dernier soir, `phrase` garde la frase della settimana.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { JOURNEY_PHRASE_MAX, markJourneyStep } from '@/lib/server/noidue/journey';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';

const Body = z.object({
  phrase: z
    .string()
    .max(JOURNEY_PHRASE_MAX * 2)
    .optional(),
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const journey = await markJourneyStep(userId, { phrase: body.phrase });
  await sendPendingSoon();
  return NextResponse.json(journey, { headers: { 'cache-control': 'no-store' } });
});
