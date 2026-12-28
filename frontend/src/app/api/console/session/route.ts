// DELETE /api/console/session — se déconnecter de l'administration.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { openRoute, tokenOf, withSession } from '@/lib/server/noidue/admin/route';
import { closeSession } from '@/lib/server/noidue/admin/session';

export const DELETE = openRoute(async (req) => {
  await closeSession(tokenOf(req));
  return withSession(NextResponse.json({ ok: true }), '');
});
