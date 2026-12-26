// DELETE /api/me/garden/[id] — efface une de mes notes (celle d'un autre : 404).
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { deleteGardenNote } from '@/lib/server/noidue/garden';

export const DELETE = coupleRoute<{ id: string }>(async (_req, userId, { id }) => {
  await deleteGardenNote(userId, id);
  return new NextResponse(null, { status: 204 });
});
