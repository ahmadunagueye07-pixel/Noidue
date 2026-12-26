// GET /api/couple/games/partite/[id] — la partie, vue par qui demande : la part
// de l'autre n'y est qu'une fois les deux scellées.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { getPartita } from '@/lib/server/noidue/partite';

export const GET = coupleRoute<{ id: string }>(async (_req, userId, { id }) =>
  NextResponse.json(await getPartita(userId, id), { headers: { 'cache-control': 'no-store' } }),
);
