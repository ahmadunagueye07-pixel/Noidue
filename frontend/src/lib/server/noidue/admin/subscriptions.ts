// La page Abonnements. Aucun paiement n'existe avant les abonnements des
// stores (tranche 7) : ce qui en dépend n'est pas ici, et la page le dit.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { addDays } from '../day';
import { adminDay, readCounters, refreshCounters, type CounterName } from './counters';
import { listCoupons, type CouponView } from './coupons';
import type { Stage } from './entry';
import { listCodes, type CodeView } from './premium-codes';

const DAY = 24 * 60 * 60_000;
const WINDOW = 30;
/** The free trial (specification, §13). */
const TRIAL_DAYS = 7;

export interface SubscriptionsData {
  stage: Stage;
  today: string;
  /** Couples with Premium, and couples trying it. */
  premium: number;
  trial: number;
  /** 30 days ago; null when nobody was counting yet. */
  premiumBefore: number | null;
  /** Free trials begun in the last 30 days. */
  trials: { started: number; running: number; ended: number };
  coupons: CouponView[];
  codes: CodeView[];
}

export async function subscriptionsData(
  stage: Stage,
  now = new Date(),
): Promise<SubscriptionsData> {
  await refreshCounters(now);
  const today = adminDay(now);
  const ago = addDays(today, -WINDOW);
  const begun = new Date(now.getTime() - (WINDOW - TRIAL_DAYS) * DAY);
  const [counters, started, running, coupons, codes] = await Promise.all([
    readCounters(ago, today, ['premium', 'trial']),
    prisma.couple.count({ where: { trialEndsAt: { gt: begun } } }),
    prisma.couple.count({ where: { trialEndsAt: { gt: now } } }),
    listCoupons(now),
    listCodes(now),
  ]);
  const on = (name: CounterName, day: string) => counters.get(name)?.get(day);
  return {
    stage,
    today,
    premium: on('premium', today) ?? 0,
    trial: on('trial', today) ?? 0,
    premiumBefore: on('premium', ago) ?? null,
    trials: { started, running, ended: started - running },
    coupons,
    codes,
  };
}
