// GET  /api/me/garden — mes notes du giardino segreto (les plus récentes d'abord).
// POST /api/me/garden — une nouvelle note (280 caractères au plus).
// Jamais mises en cache, jamais journalisées : seul leur auteur les lit.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { addGardenNote, GARDEN_LIMITS, listGarden } from '@/lib/server/noidue/garden';
import { apiError, readBody } from '@/lib/server/noidue/http';

const NO_STORE = { 'Cache-Control': 'no-store' };

const Note = z.object({
  text: z.string().max(GARDEN_LIMITS.text + 40),
  clientId: z.string().uuid().optional(),
});

export const GET = coupleRoute(async (_req, userId) =>
  NextResponse.json({ notes: await listGarden(userId) }, { headers: NO_STORE }),
);

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Note);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await addGardenNote(userId, body), {
    status: 201,
    headers: NO_STORE,
  });
});
