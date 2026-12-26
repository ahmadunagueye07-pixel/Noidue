// POST /api/couple/games/partite/[id]/vista — j'ai découvert le résultat : la
// partie quitte le haut de mes Giochi.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { seePartita } from '@/lib/server/noidue/partite';

export const POST = coupleRoute<{ id: string }>(async (_req, userId, { id }) => {
  await seePartita(userId, id);
  return new NextResponse(null, { status: 204 });
});
