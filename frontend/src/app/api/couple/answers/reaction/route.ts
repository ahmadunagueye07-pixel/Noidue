// PUT /api/couple/answers/reaction — ma réaction à la réponse du partenaire
// (`kind: null` la retire). Seulement quand les deux réponses sont ouvertes.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';
import { REACTION_KINDS, setReaction } from '@/lib/server/noidue/ritual';
import type { ReactionKind } from '@/lib/server/noidue/types';

const Body = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(REACTION_KINDS as [ReactionKind, ...ReactionKind[]]).nullable(),
});

export const PUT = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const reactions = await setReaction(userId, body);
  if (body.kind) await sendPendingSoon();
  return NextResponse.json(reactions, { headers: { 'cache-control': 'no-store' } });
});
