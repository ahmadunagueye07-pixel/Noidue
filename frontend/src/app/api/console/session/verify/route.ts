// POST /api/console/session/verify — deuxième pas : le code à 6 chiffres.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { audit, openRoute, tokenOf, withSession } from '@/lib/server/noidue/admin/route';
import { readSession, verifyCode } from '@/lib/server/noidue/admin/session';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({ code: z.string().max(20) });

export const POST = openRoute(async (req) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const token = tokenOf(req);
  const session = await readSession(token);
  if (!session) return apiError('SIGNED_OUT', 401);
  // Authenticator apps show « 123 456 ».
  const result = await verifyCode(token, body.code.replace(/\s/g, ''));
  if (!result.ok) {
    if (result.reason === 'WRONG') return apiError('WRONG_CODE', 403);
    return apiError(result.reason, result.reason === 'LOCKED' ? 429 : 401);
  }
  await audit(req, session.userId, result.firstKey ? 'console.first_key' : 'console.sign_in');
  return withSession(NextResponse.json({ ok: true }), result.token);
});
