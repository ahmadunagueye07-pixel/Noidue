// POST /api/console/alerts/[id] — « Marquer comme traitée », avec une note
// facultative. Si la même panne revient ensuite, une nouvelle alerte s'ouvre.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveAlert } from '@/lib/server/noidue/admin/alerts';
import { adminRoute, audit } from '@/lib/server/noidue/admin/route';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({ note: z.string().trim().max(200).optional() });

export const POST = adminRoute<{ id: string }>(async (req, admin, { id }) => {
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const result = await resolveAlert(id, body.note || undefined);
  if (result === 'unknown') return apiError('NOT_FOUND', 404);
  if (result === 'done')
    await audit(req, admin.userId, 'console.alert.done', { type: 'alert', id });
  return NextResponse.json({ ok: true });
});
