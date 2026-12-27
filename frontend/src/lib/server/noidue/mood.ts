// Meteo di noi (5 humeurs, ciel combiné, semaine), flamme et « Ti penso ».
import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { loadCoupleContext, type CoupleContext } from './couple';
import { LOW_MOODS, combineSky, isMood, type Mood } from './content';
import { addDays, coupleDay, localTime, previousDay, weekStart } from './day';
import { markDay } from './day-record';
import { computeFlame, lastWeekHeart, weekEvenings } from './flame';
import { enqueuePush } from './push';
import type { EveningDTO, FlameDTO, MoodBlock } from './types';

const LABELS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'] as const;

export class TiPensoError extends Error {
  readonly code = 'TOO_FAST';
}

export class MoodInputError extends Error {
  readonly code = 'INVALID_INPUT';
}

export class MoodDayError extends Error {
  readonly code = 'INVALID_DAY';
}

/** Tolérance d'horloge du téléphone pour l'heure du choix (`at`). */
const CLOCK_SKEW_MS = 5 * 60_000;

/**
 * Le moment où l'humeur a été choisie : celui du téléphone quand l'envoi a été
 * retardé (hors ligne), sinon maintenant. Jamais dans le futur.
 */
export function moodMoment(at: string | undefined, now: Date): Date {
  if (!at) return now;
  const t = Date.parse(at);
  if (Number.isNaN(t) || t > now.getTime() + CLOCK_SKEW_MS) return now;
  return new Date(Math.min(t, now.getTime()));
}

export async function moodBlock(ctx: CoupleContext, day: string): Promise<MoodBlock> {
  const monday = weekStart(day);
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
        mine: a,
        partner: b,
        sky: a && b ? combineSky(a, b) : null,
        isToday: d === day,
      };
    }),
  };
}

/** Where the couple stands: the flame, this week's evenings, and all of them. */
export async function diaryFor(
  ctx: CoupleContext,
  day: string,
): Promise<{ flame: FlameDTO; week: EveningDTO[]; lastHeart: string | null; evenings: number }> {
  const coupleId = ctx.couple.id;
  const members: [string, string] = [ctx.userId, ctx.partnerId];
  const [records, evenings] = await Promise.all([
    prisma.dayRecord.findMany({
      where: { coupleId, day: { gte: addDays(day, -400), lte: day } },
      select: { day: true, presentUserIds: true, answeredUserIds: true },
    }),
    prisma.dayRecord.count({ where: { coupleId, answeredUserIds: { hasEvery: members } } }),
  ]);
  return {
    flame: computeFlame(records, day, members),
    week: weekEvenings(records, day, members),
    lastHeart: lastWeekHeart(records, day, members),
    evenings,
  };
}

export async function setMood(
  userId: string,
  input: { value: string; clientId: string; at?: string | undefined },
  now = new Date(),
): Promise<MoodBlock> {
  if (!isMood(input.value)) throw new MoodInputError();
  const ctx = await loadCoupleContext(userId);
  const { couple, partnerId } = ctx;
  const today = coupleDay(now, couple.timezone);
  // Une humeur choisie hors ligne à 23:50 et partie à 00:10 reste sur la veille.
  const when = moodMoment(input.at, now);
  const day = coupleDay(when, couple.timezone);
  if (day !== today && day !== previousDay(today)) throw new MoodDayError();
  const current = await prisma.mood.findUnique({
    where: { coupleId_userId_day: { coupleId: couple.id, userId, day } },
  });
  if (current?.clientId === input.clientId) return moodBlock(ctx, day); // replay
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
  await prisma.$transaction(async (tx) => {
    const where = { coupleId_userId_day: { coupleId: couple.id, userId, day } };
    // Chosen offline, then changed: the older choice may arrive last. One at a
    // time, and the newer one stays.
    const mine = `mood:${couple.id}:${userId}:${day}`;
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', mine);
    const kept = await tx.mood.findUnique({ where, select: { chosenAt: true } });
    if (kept?.chosenAt && kept.chosenAt > when) return;
    const chosen = { value: input.value, clientId: input.clientId, chosenAt: when };
    await tx.mood.upsert({
      where,
      create: { coupleId: couple.id, userId, day, ...chosen },
      update: chosen,
    });
    await markDay(tx, couple.id, day, userId, false);
    // Grouped: at most one notification per partner per clock hour; nothing
    // for yesterday's mood arriving late.
    if (day === today) {
      await enqueuePush(tx, {
        userId: partnerId,
        kind: 'partner_mood',
        dedupeKey: `mood:${couple.id}:${userId}:${day}:${localTime(now, couple.timezone).slice(0, 2)}`,
        nome: me?.firstName ?? null,
        scheduledAt: now,
      });
    }
  });
  return moodBlock(ctx, day);
}

// « Ti penso » : la clé de la notification garde qui, vers quel couple, et quand.
const heartKey = (coupleId: string, from: string) => `tipenso:${coupleId}:${from}:`;

/**
 * When the last « Ti penso » of this key left (epoch ms), 0 if none. The key
 * ends with that moment, so the answer is the last row of its own index.
 */
async function lastHeart(db: Pick<Prisma.TransactionClient, 'pushJob'>, key: string) {
  const last = await db.pushJob.findFirst({
    where: { dedupeKey: { gte: `${key}0`, lte: `${key}9999999999999` } },
    orderBy: { dedupeKey: 'desc' },
    select: { dedupeKey: true },
  });
  return last?.dedupeKey.startsWith(key) ? Number(last.dedupeKey.slice(key.length)) : 0;
}

/**
 * My partner's last « Ti penso » of the day, for the heart on Oggi: it is seen
 * in the app even when the notification was refused, late or swept away.
 */
export async function heartOfDay(ctx: CoupleContext, day: string): Promise<string | null> {
  const at = new Date(await lastHeart(prisma, heartKey(ctx.couple.id, ctx.partnerId)));
  return coupleDay(at, ctx.couple.timezone) === day ? at.toISOString() : null;
}

/** « Ti penso » : un cœur et une vibration chez le partenaire, une fois par minute au plus. */
export async function sendTiPenso(userId: string, now = new Date()): Promise<void> {
  const { couple, partnerId } = await loadCoupleContext(userId);
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
  const key = heartKey(couple.id, userId);
  // Two quick taps arrive together: the lock makes the second one wait and
  // see the first, so the partner gets one heart, not two.
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', key);
    if (now.getTime() - (await lastHeart(tx, key)) < 60_000) throw new TiPensoError();
    await enqueuePush(tx, {
      userId: partnerId,
      kind: 'ti_penso',
      dedupeKey: `${key}${now.getTime()}`,
      nome: me?.firstName ?? null,
      scheduledAt: now,
    });
  });
}
