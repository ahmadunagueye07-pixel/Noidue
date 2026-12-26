// POST /api/couple/projects/[id]/steps — « Aggiungi una tappa ».
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { addStep, PROJECT_LIMITS } from '@/lib/server/noidue/projects';

const NewStep = z.object({
  title: z.string().max(PROJECT_LIMITS.stepTitle),
  ownerId: z.string().max(64).nullish(),
  dueLabel: z.string().max(PROJECT_LIMITS.due).nullish(),
  clientId: z.string().uuid().optional(),
});

export const POST = coupleRoute<{ id: string }>(async (req, userId, { id }) => {
  const body = await readBody(req, NewStep);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await addStep(userId, id, body), { status: 201 });
});
