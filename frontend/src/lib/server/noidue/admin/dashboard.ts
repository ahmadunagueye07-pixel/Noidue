// Les chiffres du tableau de bord : des nombres, jamais un nom ni un couple.
// Ce qui n'est pas mesuré vaut `null` ; la page dit pourquoi.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { addDays, addMonths, daysBetween, isCalendarDate } from '../day';
import {
  adminDay,
  readCounters,
  refreshCounters,
  type CounterName,
  type Counters,
} from './counters';
import type { Stage } from './entry';

/** The closed beta lasts two weeks; its thresholds are read at the end of each. */
export const BETA_DAYS = 14;
const WINDOW = 30;
const MONTHS_SHOWN = 12;

export interface Share {
  n: number;
  of: number;
}

export interface MonthReview {
  /** 1 for the first month after the launch. */
  number: number;
  from: string;
  to: string;
  current: boolean;
  /** Premium couples on its last day; null when nobody was counting. */
  premium: number | null;
  /** Of the couples whose 30th day fell in this month, those still there. */
  kept30: Share;
}

export interface DashboardData {
  stage: Stage;
  /** Today, in Rome. */
  day: string;
  /** 1 on the first day; null before it. */
  dayNumber: number | null;
  users: number;
  /** Accounts without a partner. */
  alone: number;
  couples: number;
  premium: number;
  trial: number;
  /** 30 days ago; null when nobody was counting yet. */
  before: { users: number; couples: number } | null;
  /** Couples with a sign in the last 3 days (beta) or 7 days (production). */
  still: number;
  today: number;
  flames: number;
  /** The thresholds of the beta, as they were on those days. */
  day7: number | null;
  day14: { still: Share; flames: number } | null;
  /** Length of the period below: since the first day (beta), or 30 days. */
  days: number;
  /** Evenings completed by the two, on average for a couple. */
  bothPerCouple: number | null;
  moods: number;
  projects: number;
  steps: number;
  errors503: number;
  withProject: Share;
  kept30: Share;
  /** Couples active each day, today last. */
  series: number[];
  months: MonthReview[];
}

/** The day the count starts from: written in the settings, or the first couple. */
async function firstDay(today: string): Promise<string | null> {
  const set = process.env.NOIDUE_START_DAY ?? '';
  if (isCalendarDate(set)) return set <= today ? set : null;
  const { _min } = await prisma.dailyCounter.aggregate({
    where: { name: 'newCouples', value: { gt: 0 } },
    _min: { day: true },
  });
  return _min.day;
}

const at = (c: Counters, name: CounterName, day: string): number | undefined =>
  c.get(name)?.get(day);

function sum(c: Counters, name: CounterName, from: string, to: string): number {
  let total = 0;
  for (const [day, n] of c.get(name) ?? []) if (day >= from && day <= to) total += n;
  return total;
}

/** All the couples since the first day, and those that began with a project. */
async function projectsAtStart(first: string): Promise<Share> {
  const rows = await prisma.dailyCounter.groupBy({
    by: ['name'],
    where: { name: { in: ['newCouples', 'newWithProject'] }, day: { gte: first } },
    _sum: { value: true },
  });
  const total = (name: CounterName) => rows.find((r) => r.name === name)?._sum.value ?? 0;
  return { n: total('newWithProject'), of: total('newCouples') };
}

/** Couples whose 30th day falls between `from` and `to`, and those still there. */
const kept = (c: Counters, from: string, to: string): Share => ({
  n: sum(c, 'kept30', from, to),
  of: sum(c, 'newCouples', addDays(from, -30), addDays(to, -30)),
});

async function monthsSince(first: string, today: string): Promise<MonthReview[]> {
  const starts: string[] = [];
  for (let k = 0, from = first; from <= today; from = addMonths(first, ++k)) starts.push(from);
  const shown = starts.map((from, k) => ({ from, number: k + 1 })).slice(-MONTHS_SHOWN);
  const c = await readCounters(addDays(shown[0]?.from ?? today, -30), today, [
    'premium',
    'kept30',
    'newCouples',
  ]);
  return shown.map(({ from, number }) => {
    const end = addDays(addMonths(first, number), -1);
    const current = end >= today;
    const to = current ? today : end;
    return {
      number,
      from,
      to,
      current,
      premium: at(c, 'premium', to) ?? null,
      kept30: kept(c, from, to),
    };
  });
}

export async function dashboardData(stage: Stage, now = new Date()): Promise<DashboardData> {
  await refreshCounters(now);
  const today = adminDay(now);
  const first = await firstDay(today);
  const beta = stage === 'beta';
  const dayNumber = first === null ? null : daysBetween(first, today) + 1;
  const days = beta ? (dayNumber ?? 0) : WINDOW;
  const month = addDays(today, 1 - WINDOW);
  const from = beta ? (first ?? today) : month;

  // 30 days before the window: the couples whose retention is read now.
  const oldest = addDays(month, -30);
  const c = await readCounters(from < oldest ? from : oldest, today);
  const latest = (name: CounterName) => at(c, name, today) ?? 0;
  const period = (name: CounterName) => sum(c, name, from, today);

  const users = latest('users');
  const couples = latest('couples');
  /** A couple that left during the day is still among those seen that day. */
  const seen = (name: CounterName, day = today) =>
    Math.min(at(c, name, day) ?? 0, at(c, 'couples', day) ?? 0);

  const ago = addDays(today, -WINDOW);
  const usersAgo = at(c, 'users', ago);
  const couplesAgo = at(c, 'couples', ago);

  /** A day of the beta, once it has come. */
  const betaDay = (n: number) =>
    beta && first !== null && days >= n ? addDays(first, n - 1) : null;
  const day7 = betaDay(7);
  const day14 = betaDay(BETA_DAYS);

  const evenings = period('couples');
  const bars = Math.min(days, WINDOW);

  return {
    stage,
    day: today,
    dayNumber,
    users,
    alone: Math.max(0, users - 2 * couples),
    couples,
    premium: seen('premium'),
    trial: seen('trial'),
    before:
      usersAgo === undefined || couplesAgo === undefined
        ? null
        : { users: usersAgo, couples: couplesAgo },
    still: seen(beta ? 'active3' : 'active7'),
    today: seen('active'),
    flames: seen('flames'),
    day7: day7 === null ? null : seen('flames', day7),
    day14:
      day14 === null
        ? null
        : {
            still: { n: seen('active3', day14), of: at(c, 'couples', day14) ?? 0 },
            flames: seen('flames', day14),
          },
    days,
    bothPerCouple: evenings === 0 ? null : Math.min(1, period('both') / evenings) * days,
    moods: period('moods'),
    projects: period('projects'),
    steps: period('steps'),
    errors503: period('error503'),
    withProject: await projectsAtStart(first ?? today),
    kept30: kept(c, month, today),
    series: Array.from(
      { length: bars },
      (_, i) => at(c, 'active', addDays(today, i + 1 - bars)) ?? 0,
    ),
    months: beta || first === null ? [] : await monthsSince(first, today),
  };
}
