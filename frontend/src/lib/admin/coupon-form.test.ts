import { describe, expect, it } from 'vitest';
import { couponBody, editCoupon, newCoupon, typedPercent } from './coupon-form';
import type { CouponRow } from './subscriptions-view';

const row = (over: Partial<CouponRow['terms']> = {}, status: CouponRow['status'] = 'on') =>
  ({
    terms: {
      code: 'AMORE20',
      percent: 20,
      plan: 'MONTHLY',
      months: 3,
      lastDay: '2027-03-31',
      maxUses: null,
      active: true,
      ...over,
    },
    status,
  }) as CouponRow;

describe('the coupon form', () => {
  it('opens on a usual discount, without a code', () => {
    expect(newCoupon()).toEqual({
      code: '',
      percent: '20',
      plan: 'BOTH',
      months: 1,
      days: 30,
      maxUses: 500,
    });
  });

  it('repeats the coupon to change, and keeps its date', () => {
    expect(editCoupon(row())).toEqual({
      code: 'AMORE20',
      percent: '20',
      plan: 'MONTHLY',
      months: 3,
      days: null,
      maxUses: null,
    });
  });

  it('proposes a new date for a coupon that is out of date', () => {
    expect(editCoupon(row({}, 'expired')).days).toBe(30);
  });

  it('reads the percentage as it is typed', () => {
    expect(['', '2', '25 %', '0', '95', '1000', 'abc', '025'].map(typedPercent)).toEqual([
      '',
      '2',
      '25',
      '0',
      // Never another number than the one typed: « 95 » is refused, not turned into 90.
      '95',
      '100',
      '',
      '25',
    ]);
  });

  it('writes what the server asks for', () => {
    expect(couponBody({ ...newCoupon(), code: 'amore25', percent: '25' })).toEqual({
      ok: true,
      code: 'AMORE25',
      body: { percent: 25, plan: 'BOTH', months: 1, days: 30, maxUses: 500 },
    });
    // The first year is one payment, whatever the length chosen before.
    expect(
      couponBody({ ...newCoupon(), code: 'AMORE25', plan: 'YEARLY', months: 3, maxUses: null }),
    ).toEqual({
      ok: true,
      code: 'AMORE25',
      body: { percent: 20, plan: 'YEARLY', months: 1, days: 30, maxUses: null },
    });
  });

  it('leaves the date out when it is kept', () => {
    const { ok, body } = couponBody(editCoupon(row())) as { ok: true; body: object };
    expect(ok).toBe(true);
    expect('days' in body).toBe(false);
  });

  it('says what has to be typed again', () => {
    const form = { ...newCoupon(), code: 'AMORE25' };
    expect(couponBody({ ...form, code: 'AMO' })).toEqual({ ok: false, error: 'tooShort' });
    for (const percent of ['', '4', '0', '91', '100'])
      expect(couponBody({ ...form, percent })).toEqual({ ok: false, error: 'percentRange' });
    expect(couponBody({ ...form, percent: '5' }).ok).toBe(true);
    expect(couponBody({ ...form, percent: '90' }).ok).toBe(true);
  });
});
