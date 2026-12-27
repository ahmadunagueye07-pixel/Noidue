// PATCH /api/console/coupons/[code] — modifier un coupon, le couper ou le
// remettre. Le code lui-même ne change pas ; la date de fin non plus, sauf si
// une nouvelle durée est choisie.
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { updateCoupon } from '@/lib/server/noidue/admin/coupons';
import { adminRoute, audit, onlyIn } from '@/lib/server/noidue/admin/route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { couponTerms } from '@/lib/server/noidue/admin/coupon-body';

const Body = z
  .strictObject({ ...couponTerms, active: z.boolean() })
  .partial()
  .refine((b) => Object.keys(b).length > 0);

export const PATCH = adminRoute<{ code: string }>(async (req, admin, { code }) => {
  onlyIn('production', req);
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  await updateCoupon(code, body);
  await audit(req, admin.userId, 'console.coupon.update', { type: 'coupon', id: code }, body);
  return NextResponse.json({ ok: true });
});
