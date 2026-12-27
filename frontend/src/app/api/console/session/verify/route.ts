// POST /api/console/session/verify — deuxième pas : le code à 6 chiffres. La
// langue de la page devient celle des notifications.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { audit, keepLang, openRoute, tokenOf, withSession } from '@/lib/server/noidue/admin/route';
import { readSession, verifyCode, type CodeResult } from '@/lib/server/noidue/admin/session';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({ code: z.string().max(20), lang: z.enum(['fr', 'it']).optional() });

type Refusal = Extract<CodeResult, { ok: false }>['reason'];
const REFUSALS: Record<Refusal, [code: string, status: number]> = {
  WRONG: ['WRONG_CODE', 403],
  SPENT: ['SPENT_CODE', 403],
  LOCKED: ['LOCKED', 429],
  SIGNED_OUT: ['SIGNED_OUT', 401],
};

export const POST = openRoute(async (req) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const token = tokenOf(req);
  const session = await readSession(token);
  if (!session) return apiError('SIGNED_OUT', 401);
  // Authenticator apps show « 123 456 ».
  const result = await verifyCode(token, body.code.replace(/\s/g, ''));
  if (!result.ok) return apiError(...REFUSALS[result.reason]);
  await audit(req, session.userId, result.firstKey ? 'console.first_key' : 'console.sign_in');
  const res = withSession(NextResponse.json({ ok: true }), result.token);
  return body.lang ? keepLang(res, body.lang, session.userId) : res;
});
