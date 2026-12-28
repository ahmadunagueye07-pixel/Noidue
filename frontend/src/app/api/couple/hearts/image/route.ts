// GET /api/couple/hearts/image?week= — le cœur d'une semaine, en image à garder
// ou à envoyer ; `&frase=1`, avec la phrase écrite à deux ; sans semaine,
// l'affiche de la dernière année.
export const runtime = 'nodejs';
// The poster takes some seconds to draw.
export const maxDuration = 60;

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { drawPoster, drawSentence, drawWeek } from '@/lib/server/noidue/heart-image';
import { posterPicture, sentencePicture, weekPicture } from '@/lib/server/noidue/hearts';

export const GET = coupleRoute(async (req, userId) => {
  const query = req.nextUrl.searchParams;
  const week = query.get('week');
  const draw = async () => {
    if (week === null) return drawPoster(await posterPicture(userId));
    if (query.has('frase')) return drawSentence(await sentencePicture(userId, week));
    return drawWeek(await weekPicture(userId, week));
  };
  const png = await draw();
  return new NextResponse(png, {
    headers: { 'content-type': 'image/png', 'cache-control': 'no-store' },
  });
});
