// « I vostri cuori » : un cœur par semaine, calculé à la lecture depuis les
// meteo, le journal des soirées et la phrase écrite à deux. Rien n'est gardé en
// plus : rien ne peut se contredire, et les semaines passées ont leur cœur aussi.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { bulletinOf } from './bulletin';
import { isMood } from './content';
import { CoupleError, loadCoupleContext, type CoupleContext } from './couple';
import { addDays, coupleDay, isCalendarDate, weekStart } from './day';
import { heartFinished, weaveOf, YEAR_OF_HEARTS, type Evening, type HeartDay } from './filo';
import type { Names, PosterPicture, SentencePicture, WeekPicture } from './heart-image';
import { RitualError } from './ritual-error';
import { readEvenings } from './ritual';
import { hemmedWeeks, sentenceOf, wholeSentence } from './sentence';
import type { HeartDTO, HeartDetailDTO, HeartsDTO } from './types';

/** Half a year at a time. */
const PAGE = 26;

/** The hearts of these weeks (Mondays), in the same order. */
async function heartsOf(ctx: CoupleContext, weeks: string[]): Promise<HeartDTO[]> {
  if (!weeks.length) return [];
  const sorted = [...weeks].sort();
  const coupleId = ctx.couple.id;
  const day = { gte: sorted[0]!, lte: addDays(sorted.at(-1)!, 6) };
  const [members, moods, records, hemmed] = await Promise.all([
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
    hemmedWeeks(coupleId, weeks),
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
    hem: hemmed.has(week),
  }));
}

/** The weeks where at least one thread went through, or with a sentence, oldest first. */
async function wovenWeeks(coupleId: string): Promise<string[]> {
  const [records, hemmed] = await Promise.all([
    prisma.dayRecord.findMany({
      where: { coupleId, answeredUserIds: { isEmpty: false } },
      select: { day: true },
    }),
    hemmedWeeks(coupleId),
  ]);
  return [...new Set([...records.map((r) => weekStart(r.day)), ...hemmed])].sort();
}

export async function listHearts(
  userId: string,
  opts: { cursor?: string; limit?: number } = {},
  now = new Date(),
): Promise<HeartsDTO> {
  const ctx = await loadCoupleContext(userId);
  const today = coupleDay(now, ctx.couple.timezone);
  const woven = await wovenWeeks(ctx.couple.id);
  const weeks = [...new Set([...woven, weekStart(today)])].sort().reverse();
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

/** The couple of a week that is theirs: a Monday, already come, not before the two of them. */
async function coupleInWeek(userId: string, week: string, now: Date) {
  const ctx = await loadCoupleContext(userId);
  const today = coupleDay(now, ctx.couple.timezone);
  const first = ctx.couple.startedAt ?? today;
  if (!isCalendarDate(week) || weekStart(week) !== week || week > today)
    throw new RitualError('INVALID_DAY');
  if (week < weekStart(first)) throw new CoupleError('NOT_FOUND');
  return { ctx, today, first };
}

export async function heartOfWeek(
  userId: string,
  week: string,
  now = new Date(),
): Promise<HeartDetailDTO> {
  const { ctx, today, first } = await coupleInWeek(userId, week, now);
  const end = addDays(week, 6);
  const questions = await prisma.dailyQuestion.findMany({
    where: { coupleId: ctx.couple.id, day: { gte: week, lte: end, lt: today } },
    orderBy: { day: 'asc' },
    select: { day: true, questionId: true },
  });
  const [[heart], evenings, sentence] = await Promise.all([
    heartsOf(ctx, [week]),
    readEvenings(ctx, questions),
    sentenceOf(ctx, week, now),
  ]);
  const { days, hem } = heart!;
  return {
    week,
    days,
    hem,
    today,
    first,
    evenings,
    sentence,
    bulletin: heartFinished(days, today) ? bulletinOf(days, week, today) : null,
  };
}

/** The partner on the left of the heart first. */
async function namesOf(coupleId: string): Promise<Names> {
  const members = await prisma.coupleMember.findMany({
    where: { coupleId },
    orderBy: { joinedAt: 'asc' },
    select: { user: { select: { firstName: true } } },
  });
  return [members[0]?.user.firstName ?? null, members[1]?.user.firstName ?? null];
}

type InWeek = Awaited<ReturnType<typeof coupleInWeek>>;

async function pictureOf({ ctx, today, first }: InWeek, week: string): Promise<WeekPicture> {
  const [[heart], names] = await Promise.all([heartsOf(ctx, [week]), namesOf(ctx.couple.id)]);
  return { names, week, weave: weaveOf(heart!.days, today, first, heart!.hem) };
}

/** What the image of a week is drawn from: nothing of what was written. */
export async function weekPicture(
  userId: string,
  week: string,
  now = new Date(),
): Promise<WeekPicture> {
  return pictureOf(await coupleInWeek(userId, week, now), week);
}

/** The same with their sentence, once it is whole. */
export async function sentencePicture(
  userId: string,
  week: string,
  now = new Date(),
): Promise<SentencePicture> {
  const at = await coupleInWeek(userId, week, now);
  const [picture, sentence] = await Promise.all([pictureOf(at, week), wholeSentence(at.ctx, week)]);
  if (!sentence) throw new CoupleError('NOT_FOUND');
  return { ...picture, ...sentence };
}

/** What the poster is drawn from: the finished hearts of the last year. */
export async function posterPicture(userId: string, now = new Date()): Promise<PosterPicture> {
  const ctx = await loadCoupleContext(userId);
  const today = coupleDay(now, ctx.couple.timezone);
  const first = ctx.couple.startedAt ?? today;
  // One more than a year: the last one may still be on the loom.
  const weeks = (await wovenWeeks(ctx.couple.id)).slice(-YEAR_OF_HEARTS - 1);
  const [hearts, names] = await Promise.all([heartsOf(ctx, weeks), namesOf(ctx.couple.id)]);
  const finished = hearts.filter((h) => heartFinished(h.days, today)).slice(-YEAR_OF_HEARTS);
  if (!finished.length) throw new CoupleError('NOT_FOUND');
  return {
    names,
    hearts: finished.map(({ week, days, hem }) => ({
      week,
      weave: weaveOf(days, today, first, hem),
    })),
  };
}
