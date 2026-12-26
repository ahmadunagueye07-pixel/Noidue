// Rythme des rappels : présents pour un couple qui a ses habitudes, discrets
// quand il fait une pause. Un rappel ignoré tous les soirs finit par faire
// couper les avvisi, ou par faire partir.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { addDays, daysBetween } from './day';

/** Days without a sign after which the evening call becomes a weekly one… */
export const PAUSE_AFTER = 7;
/** … and after which there is none. The partner's own gestures still arrive. */
export const SILENT_AFTER = 30;
/** « La fiamma vi aspetta » is for couples who answered in the last days. */
const HABIT_DAYS = 3;

/** Is tonight an evening to call someone last seen `away` days ago? */
export function callsTonight(away: number): boolean {
  if (away <= PAUSE_AFTER) return true;
  return away <= SILENT_AFTER && away % 7 === 0;
}

/** Last day each partner took part (answer, weather, game…) and answered. */
export interface Sign {
  seen: string;
  answered: string | null;
}

/** By user id, over the last month: one query for all the couples of a tick. */
export async function lastSigns(coupleIds: string[], day: string): Promise<Map<string, Sign>> {
  if (coupleIds.length === 0) return new Map();
  const rows = await prisma.$queryRaw<{ userId: string; seen: string; answered: string | null }[]>`
    SELECT p."userId",
           max(r."day") AS "seen",
           max(r."day") FILTER (WHERE p."userId" = ANY(r."answeredUserIds")) AS "answered"
    FROM "DayRecord" r CROSS JOIN LATERAL unnest(r."presentUserIds") AS p("userId")
    WHERE r."coupleId" = ANY(${coupleIds}) AND r."day" >= ${addDays(day, -SILENT_AFTER)}
    GROUP BY p."userId"`;
  return new Map(rows.map((r) => [r.userId, { seen: r.seen, answered: r.answered }]));
}

/** Days since `userId` last took part; since they joined, if they never did. */
export function daysAway(sign: Sign | undefined, joinedDay: string, day: string): number {
  const last = sign && sign.seen > joinedDay ? sign.seen : joinedDay;
  return Math.max(0, daysBetween(last, day));
}

/** Did one of them answer in the last evenings, or have they just started? */
export function inTheHabit(
  signs: (Sign | undefined)[],
  startedDay: string | null,
  day: string,
): boolean {
  const since = addDays(day, -HABIT_DAYS);
  return (
    (startedDay !== null && startedDay >= since) ||
    signs.some((s) => s?.answered != null && s.answered >= since)
  );
}
