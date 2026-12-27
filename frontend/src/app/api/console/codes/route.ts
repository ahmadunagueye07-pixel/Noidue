// POST /api/console/codes — créer des codes Premium pour les couples testeurs
// (bêta) : 1, 5 ou 10 à la fois, pour 1, 3 ou 6 mois.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createCodes } from '@/lib/server/noidue/admin/premium-codes';
import { adminRoute, audit, onlyIn } from '@/lib/server/noidue/admin/route';
import { apiError, readBody } from '@/lib/server/noidue/http';

const Body = z.object({
  count: z.union([z.literal(1), z.literal(5), z.literal(10)]),
  months: z.union([z.literal(1), z.literal(3), z.literal(6)]),
});

export const POST = adminRoute(async (req, admin) => {
  onlyIn('beta', req);
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  const codes = await createCodes(body.count, body.months);
  await audit(req, admin.userId, 'console.codes.create', undefined, body);
  return NextResponse.json({ codes }, { status: 201 });
});
