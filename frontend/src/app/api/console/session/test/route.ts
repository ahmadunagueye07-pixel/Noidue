// POST /api/console/session/test — premier pas sans Google, sur un serveur
// d'essai seulement (voir admin/entry.ts). Inexistante (404) partout ailleurs.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { testCodeMatches } from '@/lib/server/noidue/dev-login';
import { adminReady, TEST_ADMIN_EMAIL, testDoor } from '@/lib/server/noidue/admin/entry';
import { openRoute, withSession } from '@/lib/server/noidue/admin/route';
import { admit } from '@/lib/server/noidue/admin/session';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { takeDoorTry } from '@/lib/server/noidue/join-limit';

const Body = z.object({ code: z.string().max(64).optional() });

export const POST = openRoute(async (req) => {
  const door = testDoor();
  if (door.kind === 'off' || !adminReady()) return apiError('NOT_FOUND', 404);
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  if (door.kind === 'code') {
    const attempt = await takeDoorTry(req);
    if (attempt.limited) return apiError('LOCKED', 429);
    if (!testCodeMatches(door.code, body.code)) return apiError('WRONG_CODE', 403);
    await attempt.refund();
  }
  const token = await admit(TEST_ADMIN_EMAIL);
  if (!token) return apiError('REFUSED', 403);
  return withSession(NextResponse.json({ ok: true }), token);
});
