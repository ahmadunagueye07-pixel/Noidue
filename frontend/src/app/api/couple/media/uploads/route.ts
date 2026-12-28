// POST /api/couple/media/uploads — prépare l'envoi d'une photo ou d'une vidéo :
// deux URL signées (fichier + vignette), valables 15 minutes, pour la taille
// et le type annoncés. L'app envoie les fichiers au stockage, puis confirme
// (POST /api/couple/memories, /api/couple/daily-photo, ou PUT /api/me/photo
// pour la photo de profil).
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { createUpload, MEDIA_LIMITS } from '@/lib/server/noidue/memories';

const Upload = z.object({
  purpose: z.enum(['memory', 'daily', 'profile']),
  kind: z.enum(['PHOTO', 'VIDEO']),
  mime: z.enum(['image/jpeg', 'video/mp4', 'video/quicktime']),
  bytes: z.number().int().min(1).max(MEDIA_LIMITS.videoBytes),
  thumbBytes: z.number().int().min(1).max(MEDIA_LIMITS.thumbBytes),
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Upload);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await createUpload(userId, body), {
    status: 201,
    headers: { 'Cache-Control': 'no-store' },
  });
});
