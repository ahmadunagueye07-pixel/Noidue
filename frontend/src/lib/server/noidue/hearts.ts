// « I vostri cuori » : un cœur par semaine, calculé à la lecture depuis les
// meteo et le journal des soirées. Rien n'est gardé en plus : rien ne peut se
// contredire, et les semaines passées ont leur cœur aussi.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { bulletinOf } from './bulletin';
import { isMood } from './content';
import { CoupleError, loadCoupleContext, type CoupleContext } from './couple';
import { addDays, coupleDay, isCalendarDate, weekStart } from './day';
import { heartFinished, type Evening, type HeartDay } from './filo';
import { RitualError } from './ritual-error';
import { readEvenings } from './ritual';
import type { HeartDTO, HeartDetailDTO, HeartsDTO } from './types';

/** Half a year at a time. */
const PAGE = 26;

/** The hearts of these weeks (Mondays), in the same order. */
async function heartsOf(ctx: CoupleContext, weeks: string[]): Promise<HeartDTO[]> {
  if (!weeks.length) return [];
  const sorted = [...weeks].sort();
  const coupleId = ctx.couple.id;
  const day = { gte: sorted[0]!, lte: addDays(sorted.at(-1)!, 6) };
  const [members, moods, records] = await Promise.all([
    prisma.coupleMember.findMany({
      where: { coupleId },
      orderBy: { joinedAt: 'asc' },
      select: { userId: true },
    }),
    prisma.mood.findMany({
      where: { coupleId, day },
      select: { userId: true, day: true, value: true },
    }),
    prisma.dayRecord.findMany({
      where: { coupleId, day },
      select: { day: true, answeredUserIds: true },
    }),
  ]);
  const key = (d: string, userId: string | undefined) => `${d} ${userId}`;
  const weather = new Map(moods.map((m) => [key(m.day, m.userId), m.value]));
  const answered = new Set(records.flatMap((r) => r.answeredUserIds.map((id) => key(r.day, id))));
  // On the left who opened the space, on the right who joined: the same heart for both.
  const evening = (d: string, member: number): Evening => {
    const k = key(d, members[member]?.userId);
    const mood = weather.get(k);
    return { mood: isMood(mood) ? mood : null, crossed: answered.has(k) };
  };
  return weeks.map((week) => ({
    week,
    days: Array.from({ length: 7 }, (_, i): HeartDay => {
      const d = addDays(week, i);
      return { day: d, left: evening(d, 0), right: evening(d, 1) };
    }),
  }));
}

export async function listHearts(
  userId: string,
  opts: { cursor?: string; limit?: number } = {},
  now = new Date(),
): Promise<HeartsDTO> {
  const ctx = await loadCoupleContext(userId);
  const today = coupleDay(now, ctx.couple.timezone);
  const records = await prisma.dayRecord.findMany({
    where: { coupleId: ctx.couple.id, answeredUserIds: { isEmpty: false } },
    select: { day: true },
  });
  const weeks = [...new Set([today, ...records.map((r) => r.day)].map(weekStart))].sort().reverse();
  const { cursor, limit = PAGE } = opts;
  const rest = cursor ? weeks.filter((w) => w < cursor) : weeks;
  const page = rest.slice(0, limit);
  return {
    today,
    first: ctx.couple.startedAt ?? today,
    total: weeks.length,
    items: await heartsOf(ctx, page),
    nextCursor: rest.length > limit ? page.at(-1)! : null,
  };
}

export async function heartOfWeek(
  userId: string,
  week: string,
  now = new Date(),
): Promise<HeartDetailDTO> {
  const ctx = await loadCoupleContext(userId);
  const today = coupleDay(now, ctx.couple.timezone);
  const first = ctx.couple.startedAt ?? today;
  if (!isCalendarDate(week) || weekStart(week) !== week || week > today)
    throw new RitualError('INVALID_DAY');
  if (week < weekStart(first)) throw new CoupleError('NOT_FOUND');
  const end = addDays(week, 6);
  const questions = await prisma.dailyQuestion.findMany({
    where: { coupleId: ctx.couple.id, day: { gte: week, lte: end, lt: today } },
    orderBy: { day: 'asc' },
    select: { day: true, questionId: true },
  });
  const [[heart], evenings] = await Promise.all([
    heartsOf(ctx, [week]),
    readEvenings(ctx, questions),
  ]);
  const { days } = heart!;
  return {
    week,
    days,
    today,
    first,
    evenings,
    bulletin: heartFinished(days, today) ? bulletinOf(days, week, today) : null,
  };
}
