// GET /api/couple/photos — ma photo de profil et celle de mon partenaire
// (liens signés, valables une heure ; null = l'initiale). Personne d'autre :
// ni un autre couple, ni celui qui a quitté l'espace.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { getCouplePhotos } from '@/lib/server/noidue/profile-photo';

export const GET = coupleRoute(async (_req, userId) =>
  NextResponse.json(await getCouplePhotos(userId), { headers: { 'Cache-Control': 'no-store' } }),
);
