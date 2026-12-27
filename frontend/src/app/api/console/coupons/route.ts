// POST /api/console/coupons — créer un coupon de réduction (production).
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isCouponCode } from '@/lib/admin/coupon-rules';
import { createCoupon } from '@/lib/server/noidue/admin/coupons';
import { adminRoute, audit, onlyIn } from '@/lib/server/noidue/admin/route';
import { apiError, readBody } from '@/lib/server/noidue/http';
import { couponTerms } from '@/lib/server/noidue/admin/coupon-body';

const Body = z.object({
  code: z
    .string()
    .transform((s) => s.trim().toUpperCase())
    .refine(isCouponCode),
  ...couponTerms,
});

export const POST = adminRoute(async (req, admin) => {
  onlyIn('production', req);
  const body = await readBody(req, Body);
  if (!body) return apiError('INVALID_INPUT', 400);
  await createCoupon(body);
  const { code, ...terms } = body;
  await audit(req, admin.userId, 'console.coupon.create', { type: 'coupon', id: code }, terms);
  return NextResponse.json({ code }, { status: 201 });
});
