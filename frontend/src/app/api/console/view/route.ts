// POST /api/console/view — la langue (avant même d'entrer), et la vue montrée
// par un serveur d'essai (bêta ou production).
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { LANG_COOKIE, VIEW_COOKIE } from '@/lib/admin/cookies';
import { keepCookie, openRoute, tokenOf } from '@/lib/server/noidue/admin/route';
import { readSession } from '@/lib/server/noidue/admin/session';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { prisma } from '@/lib/server/prisma';

const Body = z
  .object({
    lang: z.enum(['fr', 'it']).optional(),
    stage: z.enum(['beta', 'production']).optional(),
  })
  .refine((b) => b.lang ?? b.stage);

const YEAR = 365 * 24 * 60 * 60;

export const POST = openRoute(async (req) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const res = NextResponse.json({ ok: true });
  if (body.stage) keepCookie(res, VIEW_COOKIE, body.stage, YEAR);
  if (body.lang) {
    keepCookie(res, LANG_COOKIE, body.lang, YEAR);
    // What is sent later (notifications, e-mails) speaks the same language.
    const session = await readSession(tokenOf(req));
    if (session?.step === 'in')
      await prisma.adminProfile.update({
        where: { userId: session.userId },
        data: { lang: body.lang },
      });
  }
  return res;
});
