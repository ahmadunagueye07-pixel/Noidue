// GET /api/couple/hearts/[week] — le cœur d'une semaine (son lundi), ses soirées
// passées et, une fois fini, son bulletin.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { heartOfWeek } from '@/lib/server/noidue/hearts';

export const GET = coupleRoute<{ week: string }>(async (_req, userId, { week }) =>
  NextResponse.json(await heartOfWeek(userId, week), {
    headers: { 'cache-control': 'no-store' },
  }),
);
