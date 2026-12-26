// PATCH  /api/couple/projects/[id]/steps/[stepId] — « Segna come fatto », responsabile, date.
// DELETE /api/couple/projects/[id]/steps/[stepId]
// Une tappa complétée prévient le partenaire une seule fois (dedupe par tappa).
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { deleteStep, PROJECT_LIMITS, updateStep } from '@/lib/server/noidue/projects';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';

const Patch = z.object({
  title: z.string().max(PROJECT_LIMITS.stepTitle).optional(),
  ownerId: z.string().max(64).nullish(),
  dueLabel: z.string().max(PROJECT_LIMITS.due).nullish(),
  done: z.boolean().optional(),
});

type Params = { id: string; stepId: string };

export const PATCH = coupleRoute<Params>(async (req, userId, { id, stepId }) => {
  const body = await readBody(req, Patch);
  if (!body) return apiError('INVALID_INPUT', 400);
  const project = await updateStep(userId, id, stepId, body);
  if (body.done === true) await sendPendingSoon();
  return NextResponse.json(project);
});

export const DELETE = coupleRoute<Params>(async (_req, userId, { id, stepId }) => {
  return NextResponse.json(await deleteStep(userId, id, stepId));
});
