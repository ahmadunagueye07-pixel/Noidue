// « Le vostre date » (cahier §7, §10, fonction 20) : les dates du couple,
// fêtées chaque année, le compleanno de chacun, et le rappel de la veille.
// Une date d'un autre couple répond toujours NOT_FOUND, jamais 403.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { CoupleError, getCoupleState } from './couple';
import { addDays, coupleDay, isCalendarDate, localTime } from './day';
import { sentBefore } from './once';
import { enqueuePush, type EnqueuePushInput } from './push';
import type { CoupleState } from './types';

export const DATE_LIMITS = { dates: 20, title: 60 } as const;
const YEAR_MIN = 1900;
/** A date to come (il matrimonio…) may be up to ten years ahead. */
const YEARS_AHEAD = 10;

/** The day before, between 10:00 and 12:00 at the couple's time. */
export const DATE_REMIND_FROM = '10:00';
export const DATE_REMIND_UNTIL = '12:00';
const SAN_VALENTINO = '02-14';

function invalid(): never {
  throw new CoupleError('INVALID_INPUT');
}

/** `MM-DD` that exists in a leap year: the 29th of February is celebrated on the 28th otherwise. */
export function isMonthDay(md: string): boolean {
  return /^\d{2}-\d{2}$/.test(md) && isCalendarDate(`2024-${md}`);
}

/**
 * A date as the app sends it: `MM-DD`, or `YYYY-MM-DD` when the year of the
 * first time is known (1900 to ten years ahead). Null when it makes no sense.
 */
export function parseDateOfCouple(
  date: string,
  today: string,
): { monthDay: string; year: number | null } | null {
  if (isMonthDay(date)) return { monthDay: date, year: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isCalendarDate(date)) return null;
  const year = Number(date.slice(0, 4));
  if (year < YEAR_MIN || year > Number(today.slice(0, 4)) + YEARS_AHEAD) return null;
  return { monthDay: date.slice(5), year };
}

function cleanTitle(t: string): string {
  // One line, no control characters: it is shown as a title, never as a text.
  const v = Array.from(t, (ch) => (ch < ' ' || ch === '\u007f' ? ' ' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  if (!v || v.length > DATE_LIMITS.title) invalid();
  return v;
}

/** My open couple space and its day; a closed space is read-only. */
async function openCouple(userId: string, now: Date): Promise<{ coupleId: string; today: string }> {
  const row = await prisma.coupleMember.findUnique({
    where: { userId },
    select: { coupleId: true, couple: { select: { closedAt: true, timezone: true } } },
  });
  if (!row) throw new CoupleError('NO_COUPLE');
  if (row.couple.closedAt) throw new CoupleError('COUPLE_CLOSED');
  return { coupleId: row.coupleId, today: coupleDay(now, row.couple.timezone) };
}

async function stateFor(userId: string, now: Date): Promise<CoupleState> {
  const state = await getCoupleState(userId, now);
  if (!state) throw new CoupleError('NO_COUPLE');
  return state;
}

export async function addCoupleDate(
  userId: string,
  input: { title: string; date: string; clientId?: string | undefined },
  now = new Date(),
): Promise<CoupleState> {
  const title = cleanTitle(input.title);
  const { coupleId, today } = await openCouple(userId, now);
  const when = parseDateOfCouple(input.date, today) ?? invalid();
  await prisma.$transaction(async (tx) => {
    if (await sentBefore(tx, userId, input.clientId, coupleId)) return;
    // Two additions at once never make 21: count and insert under the couple's lock.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`dates:${coupleId}`}))`;
    if ((await tx.coupleDate.count({ where: { coupleId } })) >= DATE_LIMITS.dates)
      throw new CoupleError('TOO_MANY_DATES');
    await tx.coupleDate.create({ data: { coupleId, title, ...when } });
  });
  return stateFor(userId, now);
}

export async function updateCoupleDate(
  userId: string,
  id: string,
  patch: { title?: string | undefined; date?: string | undefined },
  now = new Date(),
): Promise<CoupleState> {
  if (patch.title === undefined && patch.date === undefined) invalid();
  const data: { title?: string; monthDay?: string; year?: number | null } = {};
  if (patch.title !== undefined) data.title = cleanTitle(patch.title);
  const { coupleId, today } = await openCouple(userId, now);
  if (patch.date !== undefined)
    Object.assign(data, parseDateOfCouple(patch.date, today) ?? invalid());
  const r = await prisma.coupleDate.updateMany({ where: { id, coupleId }, data });
  if (r.count === 0) throw new CoupleError('NOT_FOUND');
  return stateFor(userId, now);
}

export async function deleteCoupleDate(
  userId: string,
  id: string,
  now = new Date(),
): Promise<CoupleState> {
  const { coupleId } = await openCouple(userId, now);
  const r = await prisma.coupleDate.deleteMany({ where: { id, coupleId } });
  if (r.count === 0) throw new CoupleError('NOT_FOUND');
  return stateFor(userId, now);
}

/** My birthday, `MM-DD` (never the year); null removes it. My partner sees it. */
export async function setBirthday(
  userId: string,
  monthDay: string | null,
  now = new Date(),
): Promise<CoupleState> {
  if (monthDay !== null && !isMonthDay(monthDay)) invalid();
  await openCouple(userId, now);
  await prisma.user.update({ where: { id: userId }, data: { birthday: monthDay } });
  return stateFor(userId, now);
}

// ── Il promemoria della vigilia ─────────────────────────────────────────────

/** What a day celebrates: its `MM-DD`, and the 29th of February on the 28th of a common year. */
export function monthDaysOf(day: string): string[] {
  const md = day.slice(5);
  return md === '02-28' && !isCalendarDate(`${day.slice(0, 4)}-02-29`) ? [md, '02-29'] : [md];
}

type Reminder = Pick<EnqueuePushInput, 'kind' | 'nome' | 'vars'>;

/**
 * The day before a date that counts, between 10:00 and 12:00 at the couple's
 * time: one notification per person and per day, the most important one
 * (anniversary, the partner's birthday, a date of the couple, San Valentino).
 * Never with « Avvisi » off, never in a space that is waiting or closed. The
 * title of a date of the couple never reaches the lock screen.
 */
export async function runDatesTick(deps: { now?: Date } = {}): Promise<{ dates: number }> {
  const now = deps.now ?? new Date();
  const zones = await prisma.couple.findMany({
    distinct: ['timezone'],
    where: { closedAt: null },
    select: { timezone: true },
  });
  let sent = 0;
  for (const { timezone } of zones) {
    const t = localTime(now, timezone);
    if (t < DATE_REMIND_FROM || t >= DATE_REMIND_UNTIL) continue;
    const tomorrow = addDays(coupleDay(now, timezone), 1);
    const year = Number(tomorrow.slice(0, 4));
    const mds = monthDaysOf(tomorrow);
    const valentine = mds.includes(SAN_VALENTINO);
    const couples = await prisma.couple.findMany({
      where: {
        timezone,
        closedAt: null,
        members: { some: { user: { notificationsEnabled: true } } },
        // Only the couples with something tomorrow (every couple on the 13th of February).
        ...(valentine
          ? {}
          : {
              OR: [
                ...mds.map((md) => ({ since: { endsWith: `-${md}` } })),
                { members: { some: { user: { birthday: { in: mds } } } } },
                { dates: { some: { monthDay: { in: mds } } } },
              ],
            }),
      },
      select: {
        id: true,
        since: true,
        members: {
          select: {
            userId: true,
            user: { select: { firstName: true, birthday: true, notificationsEnabled: true } },
          },
        },
        dates: { where: { monthDay: { in: mds } }, select: { year: true } },
      },
    });
    const pairs = couples.filter((c) => c.members.length === 2);
    if (pairs.length === 0) continue;
    const keyOf = (userId: string) => `tomorrow:${userId}:${tomorrow}`;
    const already = new Set(
      (
        await prisma.pushJob.findMany({
          where: { dedupeKey: { in: pairs.flatMap((c) => c.members.map((m) => keyOf(m.userId))) } },
          select: { dedupeKey: true },
        })
      ).map((j) => j.dedupeKey),
    );
    for (const c of pairs) {
      const sinceYear =
        c.since && mds.includes(c.since.slice(5)) ? Number(c.since.slice(0, 4)) : year;
      const anni = year - sinceYear;
      // A date whose first time is still to come counts from that year on.
      const ourDate = c.dates.some((d) => d.year === null || d.year <= year);
      for (const m of c.members) {
        if (!m.user.notificationsEnabled || already.has(keyOf(m.userId))) continue;
        const other = c.members.find((x) => x.userId !== m.userId)!.user;
        const reminder: Reminder | null =
          anni > 0
            ? {
                kind: 'anniversary_tomorrow',
                vars: { anni: anni === 1 ? '1 anno' : `${anni} anni` },
              }
            : other.birthday && mds.includes(other.birthday) && other.firstName?.trim()
              ? { kind: 'birthday_tomorrow', nome: other.firstName }
              : ourDate || (other.birthday && mds.includes(other.birthday))
                ? { kind: 'date_tomorrow' }
                : valentine
                  ? { kind: 'valentine_tomorrow' }
                  : null;
        if (!reminder) continue;
        sent += await enqueuePush(prisma, {
          userId: m.userId,
          dedupeKey: keyOf(m.userId),
          scheduledAt: now,
          ...reminder,
        });
      }
    }
  }
  return { dates: sent };
}
