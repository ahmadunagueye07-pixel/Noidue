// GET /api/couple/hearts?cursor= — « I vostri cuori », un par semaine, le plus
// récent d'abord.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { isCalendarDate } from '@/lib/server/noidue/day';
import { listHearts } from '@/lib/server/noidue/hearts';

export const GET = coupleRoute(async (req, userId) => {
  const cursor = req.nextUrl.searchParams.get('cursor');
  const opts = cursor && isCalendarDate(cursor) ? { cursor } : {};
  return NextResponse.json(await listHearts(userId, opts), {
    headers: { 'cache-control': 'no-store' },
  });
});
