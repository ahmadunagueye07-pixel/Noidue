// GET /api/console/google/start — part chez Google pour prouver son adresse.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { TRIP_COOKIE } from '@/lib/admin/cookies';
import { adminReady } from '@/lib/server/noidue/admin/entry';
import { startGoogle } from '@/lib/server/noidue/admin/google';
import { keepCookie, openRoute } from '@/lib/server/noidue/admin/route';
import { apiError } from '@/lib/server/noidue/http';

export const GET = openRoute(async () => {
  const trip = adminReady() ? startGoogle() : null;
  if (!trip) return apiError('NOT_FOUND', 404);
  const res = NextResponse.redirect(trip.url, 302);
  return keepCookie(res, TRIP_COOKIE, trip.cookie, 10 * 60, '/api/console/google');
});
