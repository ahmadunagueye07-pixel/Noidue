// Les abonnements, prêts à écrire. Aucun paiement n'existe avant ceux des
// stores : ce qui en dépend s'écrit « — » et dit quand il viendra.
import type { CouponView } from '@/lib/server/noidue/admin/coupons';
import type { CodeView } from '@/lib/server/noidue/admin/premium-codes';
import type { SubscriptionsData } from '@/lib/server/noidue/admin/subscriptions';
import type { Lang } from './alert-texts';
import {
  pricePreview,
  PRICES,
  type CodeStatus,
  type CouponPlan,
  type CouponStatus,
} from './coupon-rules';
import { formats, NONE } from './format';
import { T } from './texts';
import { outOf100, trendOf, type Kpi } from './view';

/** What the form changes. */
export interface CouponTerms {
  code: string;
  percent: number;
  plan: CouponPlan;
  months: number;
  lastDay: string;
  maxUses: number | null;
  active: boolean;
}

export interface CouponRow {
  terms: CouponTerms;
  code: string;
  percent: string;
  meta: string;
  uses: string;
  status: CouponStatus;
  statusName: string;
}

export interface CodeRow {
  code: string;
  meta: string;
  length: string;
  status: CodeStatus;
  statusName: string;
  canCopy: boolean;
  /** What its button does; none on a code that has served or is out of date. */
  toggle: 'on' | 'off' | null;
}

export interface SubscriptionsView {
  kpis: Kpi[];
  funnel: { label: string; value: string; size: number }[];
  trialsNote: string;
  revenue: { label: string; value: string }[];
  revenueNote: string;
  coupons: CouponRow[];
  couponStats: { label: string; value: string; sub: string }[];
  codes: CodeRow[];
  codesSummary: string;
}

/** « Mensuel : 7,99 € → 5,99 € pendant 3 mois ». */
export function previewLines(
  c: { percent: number; plan: CouponPlan; months: number },
  lang: Lang,
): string[] {
  const t = T[lang].coupons;
  const { price } = formats(lang);
  return pricePreview(c).map(({ plan, from, to, months }) =>
    plan === 'YEARLY'
      ? t.yearlyPrice(price(from), price(to))
      : t.monthlyPrice(price(from), price(to), months === 1 ? t.firstMonth : t.for(months)),
  );
}

/** What a coupon has cost, in cents; for « Les deux », as if all paid by the month. */
function given(c: CouponView): number {
  const [line] = pricePreview(c);
  if (!line) return 0;
  return c.uses * (line.from - line.to) * (line.plan === 'YEARLY' ? 1 : line.months);
}

export function subscriptionsView(d: SubscriptionsData, lang: Lang): SubscriptionsView {
  const t = T[lang];
  const { plans: p, coupons: c } = t;
  const f = formats(lang);
  const beta = d.stage === 'beta';
  const { started, running, ended } = d.trials;
  const on = d.coupons.filter((x) => x.status === 'on').length;
  const uses = d.coupons.reduce((sum, x) => sum + x.uses, 0);
  const codesOf = (...status: CodeStatus[]) =>
    d.codes.filter((x) => status.includes(x.status)).length;

  const couponRow = (x: CouponView): CouponRow => {
    const { code, percent, plan, months, lastDay, maxUses, active } = x;
    const term = plan === 'YEARLY' ? c.termYearly : months === 1 ? c.termOnce : c.termThree;
    const last = f.day(lastDay);
    return {
      terms: { code, percent, plan, months, lastDay, maxUses, active },
      code,
      percent: `−${f.percent({ n: percent, of: 100 })}`,
      meta: [
        plan === 'BOTH' ? c.both : c.plans[plan],
        term,
        x.status === 'expired' ? c.expiredOn(last) : c.until(last),
      ].join(' · '),
      uses: c.used(f.n(x.uses), maxUses === null ? '∞' : f.n(maxUses)),
      status: x.status,
      statusName: c.states[x.status],
    };
  };

  const codeRow = (x: CodeView): CodeRow => {
    const k = t.codes;
    const waiting = x.status === 'new' || x.status === 'available';
    const last = f.near(x.lastDay, d.today);
    return {
      code: x.code,
      meta: waiting
        ? k.useBy(last)
        : x.status === 'expired'
          ? k.expiredOn(last)
          : x.status === 'used' && x.premiumUntil
            ? k.premiumUntil(f.near(x.premiumUntil, d.today))
            : k.noMore,
      length: t.months(x.months),
      status: x.status,
      statusName: k.states[x.status],
      canCopy: waiting,
      toggle: waiting ? 'off' : x.status === 'off' ? 'on' : null,
    };
  };

  return {
    kpis: [
      {
        label: p.premium,
        value: f.n(d.premium),
        sub: beta ? p.withCodes : p.split,
        trend: beta ? undefined : trendOf(lang, d.premium, d.premiumBefore),
      },
      { label: p.trial, value: f.n(d.trial), sub: p.trialSub },
      beta
        ? { label: t.board.revenue, value: f.euros(0), sub: p.paymentsOff }
        : { label: t.board.revenue, value: NONE, sub: t.soon },
      beta
        ? { label: p.cancelled, value: f.n(0), sub: p.noneInBeta }
        : { label: p.cancelled, value: NONE, sub: t.soon },
    ],
    funnel: [
      { label: p.started, value: f.n(started), size: outOf100(started, started) },
      ...(beta
        ? [{ label: p.running, value: f.n(running), size: outOf100(running, started) }]
        : [
            { label: p.ended, value: f.n(ended), size: outOf100(ended, started) },
            { label: p.converted, value: NONE, size: 0 },
          ]),
    ],
    trialsNote: started === 0 ? p.trialsSoon : beta ? p.trialsBeta : p.conversionSoon,
    revenue: beta
      ? [{ label: p.gross, value: f.euros(0) }]
      : [p.gross, p.vat, p.fee, p.net].map((label) => ({ label, value: NONE })),
    revenueNote: beta
      ? p.revenueBeta
      : p.revenueSoon(f.price(PRICES.MONTHLY), f.price(PRICES.YEARLY)),
    coupons: d.coupons.map(couponRow),
    couponStats: [
      { label: c.active, value: f.n(on), sub: c.ofAll(d.coupons.length) },
      { label: c.uses, value: f.n(uses), sub: c.sinceStart },
      {
        label: c.given,
        value: f.euros(d.coupons.reduce((sum, x) => sum + given(x), 0)),
        sub: c.estimate,
      },
    ],
    codes: d.codes.map(codeRow),
    codesSummary: t.codes.summary(codesOf('new', 'available'), codesOf('used')),
  };
}
