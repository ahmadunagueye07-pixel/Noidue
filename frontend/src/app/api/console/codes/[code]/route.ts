// PATCH /api/console/codes/[code] — désactiver un code Premium qui n'a pas
// servi, ou le réactiver.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { switchCode } from '@/lib/server/noidue/admin/premium-codes';
import { adminRoute, audit, onlyIn } from '@/lib/server/noidue/admin/route';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({ on: z.boolean() });

export const PATCH = adminRoute<{ code: string }>(async (req, admin, { code }) => {
  onlyIn('beta', req);
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  await switchCode(code, body.on);
  const action = body.on ? 'console.code.on' : 'console.code.off';
  await audit(req, admin.userId, action, { type: 'premium-code', id: code });
  return NextResponse.json({ ok: true });
});
