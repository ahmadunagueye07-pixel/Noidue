// PUT    /api/me/photo — « Cambia la foto » : l'envoi préparé par
//        POST /api/couple/media/uploads (purpose « profile ») devient ma photo
//        de profil une fois ses fichiers vérifiés ; l'ancienne est effacée.
// DELETE /api/me/photo — « Rimuovi la foto » : l'initiale revient.
// Chacun ne touche qu'à la sienne. Réponse : les deux photos du couple.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { MediaError } from '@/lib/server/noidue/memories';
import { removeProfilePhoto, setProfilePhoto } from '@/lib/server/noidue/profile-photo';
import { drainSoon } from '@/lib/server/noidue/storage-purge';

const NO_STORE = { 'Cache-Control': 'no-store' };

const Photo = z.object({ uploadId: z.string().min(1).max(64) });

export const PUT = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Photo);
  if (!body) return apiError('INVALID_INPUT', 400);
  try {
    const photos = await setProfilePhoto(userId, body.uploadId);
    // What the phone sent, and the previous photo, leave the storage right
    // after the answer.
    drainSoon();
    return NextResponse.json(photos, { headers: NO_STORE });
  } catch (err) {
    // A file that is not what was announced: deleted right after the answer.
    if (err instanceof MediaError && err.code === 'MEDIA_INVALID') drainSoon();
    throw err;
  }
});

export const DELETE = coupleRoute(async (_req, userId) => {
  const photos = await removeProfilePhoto(userId);
  drainSoon();
  return NextResponse.json(photos, { headers: NO_STORE });
});
