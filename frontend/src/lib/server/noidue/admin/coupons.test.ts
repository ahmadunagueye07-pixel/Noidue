import { expect, it } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { createCoupon, listCoupons, updateCoupon, type CouponInput } from './coupons';

const NOW = new Date('2026-12-27T20:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const coupon = (over: Partial<CouponInput> = {}): CouponInput => ({
  code: 'AMORE20',
  percent: 20,
  plan: 'MONTHLY',
  months: 3,
  days: 30,
  maxUses: 500,
  ...over,
});
const codeOf = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (err: { code?: string; status?: number }) => [err.code, err.status],
  );

describeDb('coupons', () => {
  it('created with its last day, counted from today in Rome', async () => {
    // 23:30 in Rome on the 27th: the 30 days start there, not on the UTC day.
    await createCoupon(coupon(), new Date('2026-12-27T22:30:00Z'));
    // 00:30 in Rome on the 28th, still the 27th in UTC.
    await createCoupon(coupon({ code: 'NOTTE' }), new Date('2026-12-27T23:30:00Z'));
    const [notte, amore] = await listCoupons(NOW);
    expect(notte).toMatchObject({ code: 'NOTTE', lastDay: '2027-01-27' });
    expect(amore).toEqual({
      code: 'AMORE20',
      percent: 20,
      plan: 'MONTHLY',
      months: 3,
      lastDay: '2027-01-26',
      maxUses: 500,
      uses: 0,
      active: true,
      status: 'on',
    });
  });

  it('on the yearly plan the discount is the first year: no number of months', async () => {
    await createCoupon(coupon({ plan: 'YEARLY', months: 3 }), NOW);
    expect((await listCoupons(NOW))[0]!.months).toBe(1);
    await updateCoupon('AMORE20', { plan: 'BOTH', months: 3 }, NOW);
    expect((await listCoupons(NOW))[0]!.months).toBe(3);
    await updateCoupon('AMORE20', { plan: 'YEARLY' }, NOW);
    expect((await listCoupons(NOW))[0]!.months).toBe(1);
  });

  it('the same code twice, even at the same moment: one is refused', async () => {
    const results = await Promise.all([
      codeOf(createCoupon(coupon(), NOW)),
      codeOf(createCoupon(coupon({ percent: 50 }), NOW)),
    ]);
    expect(results.filter((r) => r === null)).toHaveLength(1);
    expect(results.find((r) => r !== null)).toEqual(['CODE_TAKEN', 409]);
    expect(await testDb.coupon.count()).toBe(1);
  });

  it('edited: the last day stays, unless another one is chosen', async () => {
    await createCoupon(coupon(), NOW);
    await updateCoupon('AMORE20', { percent: 30, maxUses: null }, later(3 * 24 * 60));
    expect((await listCoupons(NOW))[0]).toMatchObject({
      percent: 30,
      maxUses: null,
      lastDay: '2027-01-26',
      plan: 'MONTHLY',
      months: 3,
    });
    await updateCoupon('AMORE20', { days: 7 }, later(3 * 24 * 60));
    expect((await listCoupons(NOW))[0]!.lastDay).toBe('2027-01-06');
    expect(await codeOf(updateCoupon('NESSUNO', { percent: 30 }, NOW))).toEqual(['NOT_FOUND', 404]);
  });

  it('switched off and on again', async () => {
    await createCoupon(coupon(), NOW);
    await updateCoupon('AMORE20', { active: false }, NOW);
    expect((await listCoupons(NOW))[0]!.status).toBe('off');
    await updateCoupon('AMORE20', { active: true }, NOW);
    expect((await listCoupons(NOW))[0]!.status).toBe('on');
    expect((await listCoupons(later(31 * 24 * 60)))[0]!.status).toBe('expired');
  });
});
