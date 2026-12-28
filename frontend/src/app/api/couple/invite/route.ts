// POST /api/couple/invite — nouveau code, valable 7 jours (« Reinvia l'invito »).
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { regenerateInvite } from '@/lib/server/noidue/couple';
import { coupleRoute } from '@/lib/server/noidue/couple-route';

export const POST = coupleRoute(async (_req, userId) =>
  NextResponse.json(await regenerateInvite(userId)),
);
