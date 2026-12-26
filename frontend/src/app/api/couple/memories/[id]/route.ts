// GET    /api/couple/memories/[id] — un souvenir (et l'autre photo du jour
//        quand c'est une paire).
// PATCH  /api/couple/memories/[id] — titre, lieu, date, projet (l'auteur seul).
// DELETE /api/couple/memories/[id] — l'auteur seul ; les fichiers suivent.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { deleteMemory, getMemory, MEDIA_LIMITS, updateMemory } from '@/lib/server/noidue/memories';
import { drainSoon } from '@/lib/server/noidue/storage-purge';

const Patch = z.object({
  title: z
    .string()
    .max(MEDIA_LIMITS.title + 40)
    .optional(),
  place: z
    .string()
    .max(MEDIA_LIMITS.place + 40)
    .nullish(),
  day: z.string().max(10).optional(),
  projectId: z.string().max(64).nullish(),
});

type P = { id: string };

export const GET = coupleRoute<P>(async (_req, userId, { id }) =>
  NextResponse.json(await getMemory(userId, id), { headers: { 'Cache-Control': 'no-store' } }),
);

export const PATCH = coupleRoute<P>(async (req, userId, { id }) => {
  const body = await readBody(req, Patch);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await updateMemory(userId, id, body));
});

export const DELETE = coupleRoute<P>(async (_req, userId, { id }) => {
  await deleteMemory(userId, id);
  drainSoon();
  return new NextResponse(null, { status: 204 });
});
