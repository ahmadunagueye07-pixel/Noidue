// POST /api/couple/daily-photo — « Aggiungi la tua » : confirme la foto del
// giorno (une par personne et par jour du couple). Le partenaire la voit tout
// de suite ; quand les deux sont là, la paire entre dans les souvenirs.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { confirmDailyPhoto, MEDIA_LIMITS, MediaError } from '@/lib/server/noidue/memories';
import { drainSoon } from '@/lib/server/noidue/storage-purge';

const REFUSED = new Set(['DAILY_EXISTS', 'MEDIA_INVALID']);

const Daily = z.object({
  uploadId: z.string().min(1).max(64),
  caption: z
    .string()
    .max(MEDIA_LIMITS.caption + 40)
    .nullish(),
  width: z.number().int().min(1).max(20_000).nullish(),
  height: z.number().int().min(1).max(20_000).nullish(),
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Daily);
  if (!body) return apiError('INVALID_INPUT', 400);
  try {
    const photo = await confirmDailyPhoto(userId, body);
    // What the phone sent goes once copied and checked.
    drainSoon();
    return NextResponse.json(photo, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    // A refused photo (second of the day, or not what was announced): its
    // files leave the storage right after the answer.
    if (err instanceof MediaError && REFUSED.has(err.code)) drainSoon();
    throw err;
  }
});
