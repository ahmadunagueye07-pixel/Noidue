// GET /api/couple/hearts/image?week= — le cœur d'une semaine, en image à garder
// ou à envoyer ; sans semaine, l'affiche de la dernière année.
export const runtime = 'nodejs';
// The poster takes some seconds to draw.
export const maxDuration = 60;

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { drawPoster, drawWeek } from '@/lib/server/noidue/heart-image';
import { posterPicture, weekPicture } from '@/lib/server/noidue/hearts';

export const GET = coupleRoute(async (req, userId) => {
  const week = req.nextUrl.searchParams.get('week');
  const png =
    week === null
      ? await drawPoster(await posterPicture(userId))
      : await drawWeek(await weekPicture(userId, week));
  return new NextResponse(png, {
    headers: { 'content-type': 'image/png', 'cache-control': 'no-store' },
  });
});
