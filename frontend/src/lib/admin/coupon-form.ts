// Ce que contient le formulaire d'un coupon, pendant qu'on le remplit.
import { isCouponCode, MAX_PERCENT, MIN_PERCENT, type CouponPlan } from './coupon-rules';
import type { CouponRow } from './subscriptions-view';

export interface CouponForm {
  code: string;
  /** As typed: empty for a moment, sometimes. */
  percent: string;
  plan: CouponPlan;
  months: number;
  /** From today; null: the coupon keeps the date it has. */
  days: number | null;
  maxUses: number | null;
}

const DAYS = 30;

export const newCoupon = (): CouponForm => ({
  code: '',
  percent: '20',
  plan: 'BOTH',
  months: 1,
  days: DAYS,
  maxUses: 500,
});

export const editCoupon = ({ terms, status }: CouponRow): CouponForm => ({
  code: terms.code,
  percent: String(terms.percent),
  plan: terms.plan,
  months: terms.months,
  days: status === 'expired' ? DAYS : null,
  maxUses: terms.maxUses,
});

/** The number as it was typed; what is out of range is said, never changed. */
export function typedPercent(raw: string): string {
  const typed = raw.replace(/\D/g, '');
  return typed === '' ? '' : String(Number(typed)).slice(0, 3);
}

export interface CouponBody {
  percent: number;
  plan: CouponPlan;
  months: number;
  days?: number;
  maxUses: number | null;
}

/** What is wrong is named by its text, in `T.coupons`. */
export function couponBody(
  form: CouponForm,
):
  | { ok: true; code: string; body: CouponBody }
  | { ok: false; error: 'tooShort' | 'percentRange' } {
  const code = form.code.toUpperCase();
  if (!isCouponCode(code)) return { ok: false, error: 'tooShort' };
  const percent = Number(form.percent);
  if (percent < MIN_PERCENT || percent > MAX_PERCENT) return { ok: false, error: 'percentRange' };
  const { plan, days, maxUses } = form;
  return {
    ok: true,
    code,
    body: {
      percent,
      plan,
      months: plan === 'YEARLY' ? 1 : form.months,
      ...(days === null ? {} : { days }),
      maxUses,
    },
  };
}
