// PUT    /api/me/birthday — mon compleanno, `MM-DD` (jamais l'année) ; mon
//        partenaire le voit dans « Le vostre date » et reçoit un rappel la veille.
// DELETE /api/me/birthday — je le retire.
// Les deux renvoient l'état du couple.
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { setBirthday } from '@/lib/server/noidue/couple-dates';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({ birthday: z.string().max(5) });

export const PUT = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  return NextResponse.json(await setBirthday(userId, body.birthday));
});

export const DELETE = coupleRoute(async (_req, userId) => {
  return NextResponse.json(await setBirthday(userId, null));
});
