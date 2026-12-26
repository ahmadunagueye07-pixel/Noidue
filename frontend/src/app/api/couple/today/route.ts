// GET /api/couple/today — tout ce qu'affichent Oggi et Domanda pour ce soir.
// La réponse du partenaire n'y figure que si l'appelant a scellé la sienne.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { buildToday } from '@/lib/server/noidue/ritual';

export const GET = coupleRoute(async (_req, userId) =>
  NextResponse.json(await buildToday(userId), { headers: { 'cache-control': 'no-store' } }),
);
