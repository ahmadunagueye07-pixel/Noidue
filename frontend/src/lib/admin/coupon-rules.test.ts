import { describe, expect, it } from 'vitest';
import {
  codeStatus,
  couponStatus,
  isCouponCode,
  pricePreview,
  suggestCode,
  typedCode,
} from './coupon-rules';

const TODAY = '2026-12-27';

describe('the code of a coupon', () => {
  it('4 to 16 letters or digits, and what is typed is cleaned', () => {
    expect(['AMO', 'AMOR', 'A'.repeat(16), 'A'.repeat(17)].map(isCouponCode)).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(isCouponCode('AMORE-20')).toBe(false);
    // Letters stay as they are typed, so that the cursor does not jump: the
    // field shows capitals, and capitals are sent.
    expect(typedCode(' amore 20! ')).toBe('amore20');
    expect(typedCode('Perché no')).toBe('Perchno');
    expect(typedCode('x'.repeat(30))).toHaveLength(16);
  });

  it('« Générer » gives a free code that can be created as it is', () => {
    const always = () => 0;
    expect(suggestCode(20, [], always)).toBe('AMORE20');
    const second = suggestCode(20, ['AMORE20'], always);
    expect(second).not.toBe('AMORE20');
    expect(isCouponCode(second)).toBe(true);
    // The number is still being typed: a sensible one instead.
    expect(suggestCode(0, [], always)).toBe('AMORE20');
    for (let i = 0; i < 200; i++) expect(isCouponCode(suggestCode(50, []))).toBe(true);
  });
});

describe('couponStatus', () => {
  const c = { lastDay: '2027-01-26', active: true, maxUses: 500, uses: 0 };
  it('active, used up, switched off, past its last day', () => {
    expect(couponStatus(c, TODAY)).toBe('on');
    expect(couponStatus({ ...c, uses: 500 }, TODAY)).toBe('full');
    expect(couponStatus({ ...c, uses: 501, maxUses: null }, TODAY)).toBe('on');
    expect(couponStatus({ ...c, active: false, uses: 500 }, TODAY)).toBe('off');
    expect(couponStatus({ ...c, lastDay: TODAY }, TODAY)).toBe('on');
    expect(couponStatus({ ...c, lastDay: '2026-12-26', active: false }, TODAY)).toBe('expired');
  });
});

describe('pricePreview: what the couple will pay, in cents', () => {
  it('monthly, yearly, both', () => {
    expect(pricePreview({ percent: 25, plan: 'MONTHLY', months: 3 })).toEqual([
      { plan: 'MONTHLY', from: 799, to: 599, months: 3 },
    ]);
    expect(pricePreview({ percent: 30, plan: 'YEARLY', months: 3 })).toEqual([
      { plan: 'YEARLY', from: 3999, to: 2799, months: 12 },
    ]);
    expect(pricePreview({ percent: 10, plan: 'BOTH', months: 1 }).map((p) => p.to)).toEqual([
      719, 3599,
    ]);
  });
  it('a number still being typed stays within the bounds', () => {
    const to = (percent: number) => pricePreview({ percent, plan: 'MONTHLY', months: 1 })[0]!.to;
    expect([to(0), to(5), to(90), to(99), to(Number.NaN)]).toEqual([759, 759, 80, 80, 759]);
  });
});

describe('codeStatus: a Premium code of the beta', () => {
  const c = { lastDay: '2027-01-10', off: false, used: false, latest: false };
  it('new, available, used, off, expired', () => {
    expect(codeStatus(c, TODAY)).toBe('available');
    expect(codeStatus({ ...c, latest: true }, TODAY)).toBe('new');
    expect(codeStatus({ ...c, used: true, lastDay: '2026-12-01' }, TODAY)).toBe('used');
    expect(codeStatus({ ...c, off: true, latest: true }, TODAY)).toBe('off');
    expect(codeStatus({ ...c, lastDay: '2026-12-26' }, TODAY)).toBe('expired');
    expect(codeStatus({ ...c, lastDay: TODAY }, TODAY)).toBe('available');
  });
});
