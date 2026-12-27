// POST /api/console/view — la langue (avant même d'entrer), et la vue montrée
// par un serveur d'essai (bêta ou production).
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { VIEW_COOKIE } from '@/lib/admin/cookies';
import { keepCookie, keepLang, openRoute, tokenOf, YEAR } from '@/lib/server/noidue/admin/route';
import { readSession } from '@/lib/server/noidue/admin/session';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z
  .object({
    lang: z.enum(['fr', 'it']).optional(),
    stage: z.enum(['beta', 'production']).optional(),
  })
  .refine((b) => b.lang ?? b.stage);

export const POST = openRoute(async (req) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const res = NextResponse.json({ ok: true });
  if (body.stage) keepCookie(res, VIEW_COOKIE, body.stage, YEAR);
  if (body.lang) {
    const session = await readSession(tokenOf(req));
    await keepLang(res, body.lang, session?.step === 'in' ? session.userId : null);
  }
  return res;
});
