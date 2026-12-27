// La page Supervision : ce qui a cassé, ce qui marche, ce qui attend une clé.
import 'server-only';
import type { AlertView, Service } from '@/lib/admin/alerts';
import { prisma } from '@/lib/server/prisma';
import { addDays } from '../day';
import { isProviderConfigured } from '../mobile-auth';
import { storage } from '../storage';
import { listAlerts } from './alerts';
import { adminDay, readCounters, type CounterName } from './counters';
import type { Share } from './dashboard';
import { checkClocks } from './heartbeat';

const HOUR = 60 * 60_000;
const WEEK = 7 * 24 * HOUR;

export type ServiceId = Exclude<Service, 'APP'> | 'STORE';
export type ServiceState = 'up' | 'degraded' | 'off';

export interface SupervisionData {
  /** Over the last 30 days. */
  errors503: number;
  /** Openings of the app, and those that ended all at once: 7 days. */
  sessions: number;
  crashes: { android: number; ios: number };
  /** Evening questions that left on time, to the minute: 7 days. */
  onTime: Share;
  open: AlertView[];
  done: AlertView[];
  services: { id: ServiceId; state: ServiceState }[];
}

async function eveningsOnTime(now: Date): Promise<Share> {
  const [row] = await prisma.$queryRaw<Share[]>`
    SELECT count(*)::int AS "of",
      count(*) FILTER (
        WHERE "status" = 'SENT'
          AND date_trunc('minute', "sentAt") - date_trunc('minute', "dueAt") <= interval '1 minute'
      )::int AS "n"
    FROM "PushJob"
    WHERE "kind" = 'ritual'
      AND "dueAt" > ${new Date(now.getTime() - WEEK)}
      -- a phone was waiting for it: it got it, or we gave up
      AND ("status" = 'DEAD' OR ("status" = 'SENT' AND "lastError" IS NULL))`;
  return row ?? { n: 0, of: 0 };
}

async function connected(): Promise<Record<ServiceId, boolean>> {
  const phone = await prisma.user.findFirst({
    where: { pushToken: { not: null } },
    select: { id: true },
  });
  return {
    LOGIN: isProviderConfigured('google') || isProviderConfigured('apple'),
    SERVER: true,
    MEDIA: storage() !== null,
    PUSH: phone !== null,
    STORE: false, // the subscriptions of the stores: slice 7
  };
}

export async function supervisionData(now = new Date()): Promise<SupervisionData> {
  await checkClocks(now);
  const today = adminDay(now);
  const [counters, onTime, { open, done }, ready] = await Promise.all([
    readCounters(addDays(today, -29), today, [
      'error503',
      'session.android',
      'session.ios',
      'crash.android',
      'crash.ios',
    ]),
    eveningsOnTime(now),
    listAlerts(),
    connected(),
  ]);
  const total = (name: CounterName, days: number) => {
    const from = addDays(today, 1 - days);
    let sum = 0;
    for (const [day, n] of counters.get(name) ?? []) if (day >= from) sum += n;
    return sum;
  };
  const hurt = new Set<string>(
    open
      .filter((a) => a.severity !== 'INFO' && now.getTime() - a.lastAt.getTime() < HOUR)
      .map((a) => a.service),
  );
  const state = (id: ServiceId): ServiceState =>
    !ready[id] ? 'off' : hurt.has(id) ? 'degraded' : 'up';
  return {
    errors503: total('error503', 30),
    sessions: total('session.android', 7) + total('session.ios', 7),
    crashes: { android: total('crash.android', 7), ios: total('crash.ios', 7) },
    onTime,
    open,
    done,
    services: (['LOGIN', 'SERVER', 'MEDIA', 'PUSH', 'STORE'] as const).map((id) => ({
      id,
      state: state(id),
    })),
  };
}
