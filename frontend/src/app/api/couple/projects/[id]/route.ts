// PATCH  /api/couple/projects/[id] — titre, date, fondo (montant ou ajout), « Ne parliamo ».
// DELETE /api/couple/projects/[id] — le projet et ses tappe.
// Un projet d'un autre couple répond 404 NOT_FOUND, jamais 403.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { deleteProject, PROJECT_LIMITS, updateProject } from '@/lib/server/noidue/projects';

const Patch = z.object({
  title: z.string().max(PROJECT_LIMITS.title).optional(),
  targetLabel: z.string().max(PROJECT_LIMITS.label).nullish(),
  targetDate: z.string().max(10).nullish(),
  goalCents: z.number().int().nullish(),
  savedCents: z.number().int().optional(),
  addCents: z.number().int().optional(),
  discuss: z.boolean().optional(),
  clientId: z.string().uuid().optional(),
});

export const PATCH = coupleRoute<{ id: string }>(async (req, userId, { id }) => {
  const body = await readBody(req, Patch);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await updateProject(userId, id, body));
});

export const DELETE = coupleRoute<{ id: string }>(async (_req, userId, { id }) => {
  await deleteProject(userId, id);
  return new NextResponse(null, { status: 204 });
});
