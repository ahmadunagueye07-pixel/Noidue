// Meteo di noi (5 humeurs, ciel combiné, semaine), flamme et « Ti penso ».
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { loadCoupleContext, type CoupleContext } from './couple';
import { LOW_MOODS, combineSky, isMood, type Mood } from './content';
import { addDays, coupleDay, localTime } from './day';
import { markDay } from './day-record';
import { computeFlame } from './flame';
import { enqueuePush } from './push';
import type { FlameDTO, MoodBlock } from './types';

const LABELS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'] as const;

export class TiPensoError extends Error {
  readonly code = 'TOO_FAST';
}

export class MoodInputError extends Error {
  readonly code = 'INVALID_INPUT';
}

function mondayOf(day: string): string {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunedì
  return addDays(day, -dow);
}

export async function moodBlock(ctx: CoupleContext, day: string): Promise<MoodBlock> {
  const monday = mondayOf(day);
  const week = LABELS.map((_, i) => addDays(monday, i));
  const moods = await prisma.mood.findMany({
    where: { coupleId: ctx.couple.id, day: { in: week } },
    select: { userId: true, day: true, value: true },
  });
  const get = (userId: string, d: string): Mood | null => {
    const v = moods.find((x) => x.userId === userId && x.day === d)?.value;
    return isMood(v) ? v : null;
  };
  const mine = get(ctx.userId, day);
  const partner = get(ctx.partnerId, day);
  return {
    mine,
    partner,
    sky: mine && partner ? combineSky(mine, partner) : null,
    partnerLow: partner !== null && LOW_MOODS.includes(partner),
    week: week.map((d, i) => {
      const a = get(ctx.userId, d);
      const b = get(ctx.partnerId, d);
      return {
        day: d,
        label: LABELS[i]!,
        sky: a && b ? { icona: combineSky(a, b).icona } : null,
        isToday: d === day,
      };
    }),
  };
}

export async function flameFor(ctx: CoupleContext, day: string): Promise<FlameDTO> {
  const records = await prisma.dayRecord.findMany({
    where: { coupleId: ctx.couple.id, day: { gte: addDays(day, -400), lte: day } },
    select: { day: true, presentUserIds: true, answeredUserIds: true },
  });
  return computeFlame(records, day, [ctx.userId, ctx.partnerId]);
}

export async function setMood(
  userId: string,
  input: { value: string; clientId: string },
  now = new Date(),
): Promise<MoodBlock> {
  if (!isMood(input.value)) throw new MoodInputError();
  const ctx = await loadCoupleContext(userId);
  const { couple, partnerId } = ctx;
  const day = coupleDay(now, couple.timezone);
  const current = await prisma.mood.findUnique({
    where: { coupleId_userId_day: { coupleId: couple.id, userId, day } },
  });
  if (current?.clientId === input.clientId) return moodBlock(ctx, day); // replay
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
  await prisma.$transaction(async (tx) => {
    await tx.mood.upsert({
      where: { coupleId_userId_day: { coupleId: couple.id, userId, day } },
      create: { coupleId: couple.id, userId, day, value: input.value, clientId: input.clientId },
      update: { value: input.value, clientId: input.clientId },
    });
    await markDay(tx, couple.id, day, userId, false);
    // Grouped: at most one notification per partner per clock hour.
    await enqueuePush(tx, {
      userId: partnerId,
      kind: 'partner_mood',
      dedupeKey: `mood:${couple.id}:${userId}:${day}:${localTime(now, couple.timezone).slice(0, 2)}`,
      nome: me?.firstName ?? null,
    });
  });
  return moodBlock(ctx, day);
}

/** « Ti penso » : un cœur et une vibration chez le partenaire, une fois par minute au plus. */
export async function sendTiPenso(userId: string, now = new Date()): Promise<void> {
  const { couple, partnerId } = await loadCoupleContext(userId);
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
  const prefix = `tipenso:${couple.id}:${userId}:`;
  const last = await prisma.pushJob.findFirst({
    where: { kind: 'ti_penso', dedupeKey: { startsWith: prefix } },
    orderBy: { createdAt: 'desc' },
    select: { dedupeKey: true },
  });
  const lastAt = last ? Number(last.dedupeKey.slice(prefix.length)) : 0;
  if (now.getTime() - lastAt < 60_000) throw new TiPensoError();
  await enqueuePush(prisma, {
    userId: partnerId,
    kind: 'ti_penso',
    dedupeKey: `${prefix}${now.getTime()}`,
    nome: me?.firstName ?? null,
  });
}
