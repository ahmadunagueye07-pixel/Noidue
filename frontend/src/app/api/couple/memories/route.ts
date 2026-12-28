// GET  /api/couple/memories — la foto del giorno d'aujourd'hui, une page de
//      souvenirs (les plus récents d'abord, `cursor` pour la suite) et, sur la
//      première page, les photos de chaque projet. `project` : les souvenirs
//      d'un seul projet. Les liens valent une heure.
// POST /api/couple/memories — confirme un envoi : le souvenir est créé une
//      fois la copie des fichiers vérifiée ; les fichiers envoyés partent
//      juste après la réponse.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import {
  confirmMemory,
  listMemories,
  MEDIA_LIMITS,
  MediaError,
} from '@/lib/server/noidue/memories';
import { drainSoon } from '@/lib/server/noidue/storage-purge';

const NO_STORE = { 'Cache-Control': 'no-store' };

const dimension = z.number().int().min(1).max(20_000).nullish();

const NewMemory = z.object({
  uploadId: z.string().min(1).max(64),
  title: z.string().max(MEDIA_LIMITS.title + 40),
  place: z
    .string()
    .max(MEDIA_LIMITS.place + 40)
    .nullish(),
  day: z.string().max(10),
  projectId: z.string().max(64).nullish(),
  width: dimension,
  height: dimension,
  durationMs: z.number().int().min(1).max(3_600_000).nullish(),
});

export const GET = coupleRoute(async (req, userId) => {
  const p = req.nextUrl.searchParams;
  const cursor = p.get('cursor');
  const projectId = p.get('project');
  const limit = Number(p.get('limit') ?? MEDIA_LIMITS.pageSize);
  if (
    (cursor && cursor.length > 200) ||
    (projectId && projectId.length > 64) ||
    !Number.isInteger(limit)
  )
    return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await listMemories(userId, { cursor, limit, projectId }), {
    headers: NO_STORE,
  });
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, NewMemory);
  if (!body) return apiError('INVALID_INPUT', 400);
  try {
    const memory = await confirmMemory(userId, body);
    drainSoon();
    return NextResponse.json(memory, { status: 201, headers: NO_STORE });
  } catch (err) {
    // Files that are not what was announced leave the storage right after.
    if (err instanceof MediaError && err.code === 'MEDIA_INVALID') drainSoon();
    throw err;
  }
});
