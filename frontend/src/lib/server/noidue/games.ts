// Giochi : le catalogue vu par le couple (Premium voilé), « Giocato oggi », les
// parties en cours (partite.ts) et la sfida della settimana.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { loadCoupleContext, type CoupleContext } from './couple';
import { coupleDay, weekStart } from './day';
import { markDay } from './day-record';
import { isPremium } from './game-access';
import { GAMES, SFIDA_TARGET, sfidaOf } from './games-content';
import { partiteFor } from './partite';
import type { GiochiDTO } from './types';

async function giochiFor(ctx: CoupleContext, now: Date): Promise<GiochiDTO> {
  const { couple } = ctx;
  const day = coupleDay(now, couple.timezone);
  const week = weekStart(day);
  const premium = isPremium(couple, now);
  const [played, anyPlay, casa, marks, partite] = await Promise.all([
    prisma.gamePlay.findMany({ where: { coupleId: couple.id, day }, select: { gameId: true } }),
    prisma.gamePlay.findFirst({ where: { coupleId: couple.id }, select: { gameId: true } }),
    prisma.lifeProject.findFirst({
      where: { coupleId: couple.id, type: 'CASA' },
      select: { id: true },
    }),
    prisma.sfidaMark.findMany({
      where: { coupleId: couple.id, week },
      orderBy: { day: 'asc' },
      select: { day: true },
    }),
    partiteFor(ctx, now),
  ]);
  return {
    day,
    premium,
    premiumUntil:
      couple.premiumUntil && couple.premiumUntil > now
        ? coupleDay(couple.premiumUntil, couple.timezone)
        : null,
    firstTime: !anyPlay,
    playedToday: played.map((p) => p.gameId),
    hasCasaProject: !!casa,
    games: GAMES.map((g) => ({
      id: g.id,
      name: g.name,
      icon: g.icon,
      tint: g.tint,
      min: g.min,
      tags: [...g.tags],
      premium: g.premium,
      rule: g.premium && !premium ? null : g.rule,
    })),
    ...partite,
    sfida: { ...sfidaOf(week), week, days: marks.map((m) => m.day), target: SFIDA_TARGET },
  };
}

export async function buildGiochi(userId: string, now = new Date()): Promise<GiochiDTO> {
  return giochiFor(await loadCoupleContext(userId), now);
}

/** « Fatto stasera, insieme » : today counts for this week's challenge, up to the target. */
export async function markSfida(userId: string, now = new Date()): Promise<GiochiDTO> {
  const ctx = await loadCoupleContext(userId);
  const day = coupleDay(now, ctx.couple.timezone);
  const week = weekStart(day);
  await prisma.$transaction(async (tx) => {
    // Serialised per couple: two taps at once never make it 4 out of 3.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sfida:${ctx.couple.id}`}))`;
    const n = await tx.sfidaMark.count({ where: { coupleId: ctx.couple.id, week } });
    if (n < SFIDA_TARGET)
      await tx.sfidaMark.createMany({
        data: [{ coupleId: ctx.couple.id, day, week }],
        skipDuplicates: true,
      });
    await markDay(tx, ctx.couple.id, day, userId, false);
  });
  return giochiFor(ctx, now);
}
