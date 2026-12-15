// POST /api/couple/answers — scelle ma réponse du jour (définitive).
// GET  /api/couple/answers?tema=&cursor= — archive « Le vostre risposte passate ».
export const runtime = 'nodejs';

import 'server-only';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { coupleRoute } from '@/lib/server/noidue/couple-route';
import { sendPendingSoon } from '@/lib/server/noidue/push-delivery';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { listArchive, sealAnswer } from '@/lib/server/noidue/ritual';

const Body = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  text: z.string().max(5000),
  clientId: z.string().uuid(),
});

export const POST = coupleRoute(async (req, userId) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const r = await sealAnswer(userId, body);
  if (r.created) await sendPendingSoon();
  return NextResponse.json(r.today, {
    status: r.created ? 201 : 200,
    headers: { 'cache-control': 'no-store' },
  });
});

export const GET = coupleRoute(async (req, userId) => {
  const q = req.nextUrl.searchParams;
  const opts: { tema?: string; cursor?: string } = {};
  const tema = q.get('tema');
  const cursor = q.get('cursor');
  if (tema) opts.tema = tema;
  if (cursor && /^\d{4}-\d{2}-\d{2}$/.test(cursor)) opts.cursor = cursor;
  return NextResponse.json(await listArchive(userId, opts), {
    headers: { 'cache-control': 'no-store' },
  });
});
