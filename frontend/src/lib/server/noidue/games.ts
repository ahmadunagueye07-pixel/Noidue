// Giochi : le catalogue vu par le couple (Premium voilé), « Giocato oggi »,
// la sfida della settimana, « Ricordi a sorpresa », et la partie à deux
// « Casa dei sogni » où chaque choix reste scellé tant que l'autre n'a pas
// choisi (même règle d'or que Domanda).
import 'server-only';
import type { Couple } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { getQuestion } from './content';
import { loadCoupleContext, type CoupleContext } from './couple';
import { coupleDay } from './day';
import { markDay } from './day-record';
import { CASA, GAMES, getGame, SFIDA_TARGET, sfidaOf, weekStart } from './games-content';
import type { CasaDTO, GiochiDTO } from './types';

export type GameErrorCode = 'NOT_FOUND' | 'PREMIUM_REQUIRED' | 'INVALID_INPUT' | 'OUT_OF_ORDER';
export const GAME_ERROR_STATUS: Record<GameErrorCode, number> = {
  NOT_FOUND: 404,
  PREMIUM_REQUIRED: 403,
  INVALID_INPUT: 400,
  OUT_OF_ORDER: 409,
};

export class GameError extends Error {
  constructor(public readonly code: GameErrorCode) {
    super(code);
  }
}

/** Premium or still in the free trial: « 1 abbonamento per due ». */
export function isPremium(c: Pick<Couple, 'premiumUntil' | 'trialEndsAt'>, now: Date): boolean {
  return (!!c.premiumUntil && c.premiumUntil > now) || (!!c.trialEndsAt && c.trialEndsAt > now);
}

/** A stable pick for the day, different from one day to the next. */
function pickIndex(seed: string, n: number): number {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % n;
}

async function ricordoFor(ctx: CoupleContext, today: string): Promise<GiochiDTO['ricordo']> {
  const { couple, userId, partnerId } = ctx;
  const both = await prisma.dayRecord.findMany({
    where: {
      coupleId: couple.id,
      day: { lt: today },
      answeredUserIds: { hasEvery: [userId, partnerId] },
    },
    orderBy: { day: 'asc' },
    select: { day: true },
  });
  if (!both.length) return null;
  const day = both[pickIndex(`${couple.id}:${today}`, both.length)]!.day;
  const [question, answers, numero] = await Promise.all([
    prisma.dailyQuestion.findUnique({ where: { coupleId_day: { coupleId: couple.id, day } } }),
    prisma.answer.findMany({ where: { coupleId: couple.id, day } }),
    prisma.dailyQuestion.count({ where: { coupleId: couple.id, day: { lte: day } } }),
  ]);
  const q = question ? getQuestion(question.questionId) : undefined;
  const mine = answers.find((a) => a.userId === userId);
  const theirs = answers.find((a) => a.userId === partnerId);
  // Both answers exist by construction; checked again, never one without the other.
  if (!q || !mine || !theirs) return null;
  return { day, numero, tema: q.tema, testo: q.testo, mine: mine.text, partner: theirs.text };
}

async function giochiFor(ctx: CoupleContext, now: Date): Promise<GiochiDTO> {
  const { couple } = ctx;
  const day = coupleDay(now, couple.timezone);
  const week = weekStart(day);
  const premium = isPremium(couple, now);
  const [played, anyPlay, casa, marks, ricordo] = await Promise.all([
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
    ricordoFor(ctx, day),
  ]);
  return {
    day,
    premium,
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
    sfida: { ...sfidaOf(week), week, days: marks.map((m) => m.day), target: SFIDA_TARGET },
    ricordo,
  };
}

export async function buildGiochi(userId: string, now = new Date()): Promise<GiochiDTO> {
  return giochiFor(await loadCoupleContext(userId), now);
}

/** « Iniziamo » : the game counts as played today, for both; I was here today. */
export async function markPlayed(
  userId: string,
  gameId: string,
  now = new Date(),
): Promise<GiochiDTO> {
  const ctx = await loadCoupleContext(userId);
  const game = getGame(gameId);
  if (!game) throw new GameError('NOT_FOUND');
  if (game.premium && !isPremium(ctx.couple, now)) throw new GameError('PREMIUM_REQUIRED');
  const day = coupleDay(now, ctx.couple.timezone);
  await prisma.$transaction(async (tx) => {
    await tx.gamePlay.createMany({
      data: [{ coupleId: ctx.couple.id, day, gameId }],
      skipDuplicates: true,
    });
    await markDay(tx, ctx.couple.id, day, userId, false);
  });
  return giochiFor(ctx, now);
}

/** « Fatto stasera, insieme » : tonight counts for this week's challenge, up to the target. */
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

// ── Casa dei sogni ─────────────────────────────────────────────────────────

const CASA_ID = 'casa';

async function casaView(ctx: CoupleContext, sessionId: string): Promise<CasaDTO> {
  const s = await prisma.gameSession.findUniqueOrThrow({
    where: { id: sessionId },
    include: { picks: true },
  });
  const pick = (u: string, r: number) =>
    s.picks.find((p) => p.userId === u && p.round === r)?.choice ?? null;
  return {
    id: s.id,
    rounds: CASA.map((r) => ({ title: r.title, short: r.short, q: r.q, opts: [...r.opts] })),
    picks: CASA.map((_, r) => {
      const mine = pick(ctx.userId, r);
      const theirs = pick(ctx.partnerId, r);
      const v: CasaDTO['picks'][number] = { mine, partnerPicked: theirs !== null };
      if (mine !== null && theirs !== null) v.partner = theirs;
      return v;
    }),
    finished: !!s.finishedAt,
  };
}

/** The couple's last game of Casa dei sogni, if any. */
export async function getCasa(userId: string): Promise<CasaDTO | null> {
  const ctx = await loadCoupleContext(userId);
  const last = await prisma.gameSession.findFirst({
    where: { coupleId: ctx.couple.id, gameId: CASA_ID },
    orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    select: { id: true },
  });
  return last ? casaView(ctx, last.id) : null;
}

/** « Iniziamo » : the game in progress, or a new one once the last is over. */
export async function startCasa(userId: string, now = new Date()): Promise<CasaDTO> {
  const ctx = await loadCoupleContext(userId);
  const day = coupleDay(now, ctx.couple.timezone);
  const id = await prisma.$transaction(async (tx) => {
    // Both partners pressing « Iniziamo » together land in the same game.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`casa:${ctx.couple.id}`}))`;
    const open = await tx.gameSession.findFirst({
      where: { coupleId: ctx.couple.id, gameId: CASA_ID, finishedAt: null },
      select: { id: true },
    });
    await tx.gamePlay.createMany({
      data: [{ coupleId: ctx.couple.id, day, gameId: CASA_ID }],
      skipDuplicates: true,
    });
    await markDay(tx, ctx.couple.id, day, userId, false);
    if (open) return open.id;
    const made = await tx.gameSession.create({
      data: { coupleId: ctx.couple.id, gameId: CASA_ID, startedAt: now },
      select: { id: true },
    });
    return made.id;
  });
  return casaView(ctx, id);
}

/** My choice for one room, sealed for good; rooms are played in order. */
export async function pickCasa(
  userId: string,
  input: { sessionId: string; round: number; choice: number },
  now = new Date(),
): Promise<CasaDTO> {
  const ctx = await loadCoupleContext(userId);
  const { round, choice } = input;
  if (!Number.isInteger(round) || round < 0 || round >= CASA.length)
    throw new GameError('INVALID_INPUT');
  if (!Number.isInteger(choice) || choice < 0 || choice >= CASA[round]!.opts.length)
    throw new GameError('INVALID_INPUT');
  const s = await prisma.gameSession.findFirst({
    where: { id: input.sessionId, coupleId: ctx.couple.id, gameId: CASA_ID },
    include: { picks: { where: { userId } } },
  });
  if (!s) throw new GameError('NOT_FOUND');
  const mineDone = new Set(s.picks.map((p) => p.round));
  if (!mineDone.has(round)) {
    if (s.finishedAt) throw new GameError('OUT_OF_ORDER');
    for (let r = 0; r < round; r++) if (!mineDone.has(r)) throw new GameError('OUT_OF_ORDER');
    await prisma.$transaction(async (tx) => {
      // Serialised per game: two last choices at the same moment both see the
      // other one, so the game is always marked finished.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`casa-pick:${s.id}`}))`;
      await tx.gamePick.createMany({
        data: [{ sessionId: s.id, userId, round, choice }],
        skipDuplicates: true,
      });
      const total = await tx.gamePick.count({ where: { sessionId: s.id } });
      if (total >= CASA.length * 2)
        await tx.gameSession.updateMany({
          where: { id: s.id, finishedAt: null },
          data: { finishedAt: now },
        });
    });
  }
  // Choosing again for a sealed room changes nothing: the first choice stays.
  return casaView(ctx, s.id);
}
