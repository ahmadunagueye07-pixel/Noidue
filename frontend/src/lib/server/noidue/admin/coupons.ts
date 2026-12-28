// Les coupons de réduction, préparés pour les vrais paiements. Rien ne les
// applique encore : les stores le feront avec les abonnements (tranche 7).
import 'server-only';
import { couponStatus, type CouponPlan, type CouponStatus } from '@/lib/admin/coupon-rules';
import { prisma } from '@/lib/server/prisma';
import { addDays } from '../day';
import { isDuplicate } from '../db-errors';
import { adminDay } from './counters';
import { AdminError } from './admin-error';

export interface CouponInput {
  code: string;
  percent: number;
  plan: CouponPlan;
  /** Monthly payments with the discount; the yearly plan has only one. */
  months: 1 | 3;
  /** Valid for that many days, from today. */
  days: number;
  /** null = as many as wanted. */
  maxUses: number | null;
}

export interface CouponPatch {
  percent?: number | undefined;
  plan?: CouponPlan | undefined;
  months?: 1 | 3 | undefined;
  /** Absent: the last day stays the same. */
  days?: number | undefined;
  maxUses?: number | null | undefined;
  active?: boolean | undefined;
}

export interface CouponView {
  code: string;
  percent: number;
  plan: CouponPlan;
  months: number;
  lastDay: string;
  maxUses: number | null;
  uses: number;
  active: boolean;
  status: CouponStatus;
}

export async function listCoupons(now = new Date()): Promise<CouponView[]> {
  const today = adminDay(now);
  const rows = await prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
  return rows.map((c) => ({
    code: c.code,
    percent: c.percent,
    plan: c.plan as CouponPlan,
    months: c.months,
    lastDay: c.lastDay,
    maxUses: c.maxUses,
    uses: c.uses,
    active: c.active,
    status: couponStatus(c, today),
  }));
}

export async function createCoupon(input: CouponInput, now = new Date()): Promise<void> {
  const { days, ...terms } = input;
  try {
    await prisma.coupon.create({
      data: {
        ...terms,
        months: terms.plan === 'YEARLY' ? 1 : terms.months,
        lastDay: addDays(adminDay(now), days),
        createdAt: now,
      },
    });
  } catch (err) {
    if (isDuplicate(err)) throw new AdminError('CODE_TAKEN', 409);
    throw err;
  }
}

export async function updateCoupon(
  code: string,
  patch: CouponPatch,
  now = new Date(),
): Promise<void> {
  const { days, ...terms } = patch;
  const set = Object.fromEntries(Object.entries(terms).filter(([, value]) => value !== undefined));
  const { count } = await prisma.coupon.updateMany({
    where: { code },
    data: {
      ...set,
      ...(terms.plan === 'YEARLY' ? { months: 1 } : {}),
      ...(days === undefined ? {} : { lastDay: addDays(adminDay(now), days) }),
    },
  });
  if (count === 0) throw new AdminError('NOT_FOUND', 404);
}
