// Les règles des coupons et des codes Premium bêta : fonctions pures,
// partagées par le serveur (qui les impose) et les pages (qui les montrent).

export type CouponPlan = 'MONTHLY' | 'YEARLY' | 'BOTH';

/** What the two pay together, in cents (decision of 20 December 2026). */
export const PRICES = { MONTHLY: 799, YEARLY: 3999 } as const;

export const MAX_CODE = 16;
export const MIN_PERCENT = 5;
export const MAX_PERCENT = 90;
const USUAL_PERCENT = 20;

/** No I, O, 0 or 1: a code is read aloud and typed by hand. */
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const isCouponCode = (code: string): boolean => /^[A-Z0-9]{4,16}$/.test(code);

/** What is being typed, as it will be kept. */
export const typedCode = (raw: string): string =>
  raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, MAX_CODE);

/** The number while it is being typed (empty, « 1 »…) is not yet a discount. */
const sensible = (percent: number): number =>
  Math.max(MIN_PERCENT, Math.min(MAX_PERCENT, Math.round(percent) || 0));

const WORDS = ['AMORE', 'INSIEME', 'CUORE', 'DUE'];

export function suggestCode(
  percent: number,
  taken: readonly string[],
  random: () => number = Math.random,
): string {
  const pick = <T>(list: ArrayLike<T>): T => list[Math.floor(random() * list.length)]!;
  const number =
    percent >= MIN_PERCENT && percent <= MAX_PERCENT ? Math.round(percent) : USUAL_PERCENT;
  let code = `${pick(WORDS)}${number}`;
  while (taken.includes(code) && code.length < MAX_CODE) code += pick(CODE_LETTERS);
  return code;
}

export type CouponStatus = 'on' | 'off' | 'full' | 'expired';

export interface CouponState {
  /** Included. */
  lastDay: string;
  active: boolean;
  maxUses: number | null;
  uses: number;
}

export function couponStatus(c: CouponState, today: string): CouponStatus {
  if (c.lastDay < today) return 'expired';
  if (!c.active) return 'off';
  return c.maxUses !== null && c.uses >= c.maxUses ? 'full' : 'on';
}

export interface PricePreview {
  plan: 'MONTHLY' | 'YEARLY';
  /** In cents. */
  from: number;
  to: number;
  /** How long the discount lasts. */
  months: number;
}

export function pricePreview(c: {
  percent: number;
  plan: CouponPlan;
  months: number;
}): PricePreview[] {
  const left = 100 - sensible(c.percent);
  const line = (plan: 'MONTHLY' | 'YEARLY', months: number): PricePreview => ({
    plan,
    from: PRICES[plan],
    to: Math.round((PRICES[plan] * left) / 100),
    months,
  });
  return [
    ...(c.plan === 'YEARLY' ? [] : [line('MONTHLY', c.months)]),
    ...(c.plan === 'MONTHLY' ? [] : [line('YEARLY', 12)]),
  ];
}

export type CodeStatus = 'new' | 'available' | 'used' | 'off' | 'expired';

export function codeStatus(
  c: { lastDay: string; off: boolean; used: boolean; latest: boolean },
  today: string,
): CodeStatus {
  if (c.used) return 'used';
  if (c.off) return 'off';
  if (c.lastDay < today) return 'expired';
  return c.latest ? 'new' : 'available';
}
