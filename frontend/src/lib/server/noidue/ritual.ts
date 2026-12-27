// Le rituel du soir : question du jour, réponses scellées, archive.
//
// RÈGLE D'OR : le texte de la réponse du partenaire ne quitte jamais le
// serveur tant que l'appelant n'a pas scellé la sienne pour ce jour-là —
// ni texte, ni longueur, ni heure. Tout passe par `answersView()`.
import 'server-only';
import { Prisma, type Answer, type Couple } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { loadCoupleContext, type CoupleContext } from './couple';
import { getProjectQuestion, getQuestion, type Question } from './content';
import { coupleDay, daysBetween, localTime, previousDay } from './day';
import { markDay } from './day-record';
import { diaryFor, heartOfDay, moodBlock } from './mood';
import { enqueuePush } from './push';
import { chooseQuestion } from './question-choice';
import { journeyFor, journeyThemeOn } from './journey';
import { RitualError } from './ritual-error';
import { effectiveRitualTime, type RitualClock } from './ritual-time';
import type { ArchiveItem, ProjectType, ReactionKind, ReactionsDTO, TodayDTO } from './types';

export { RITUAL_ERROR_STATUS, RitualError, type RitualErrorCode } from './ritual-error';

export const REACTION_KINDS: readonly ReactionKind[] = ['CUORE', 'ANCHIO', 'SORRISO', 'GRAZIE'];

export function isReactionKind(v: unknown): v is ReactionKind {
  return typeof v === 'string' && (REACTION_KINDS as readonly string[]).includes(v);
}

/** Reactions of one day, from the caller's side. Only once both answers are open. */
function reactionsView(
  rows: { userId: string; kind: string }[],
  userId: string,
  partnerId: string,
): ReactionsDTO {
  const of = (id: string) => {
    const k = rows.find((r) => r.userId === id)?.kind;
    return isReactionKind(k) ? k : null;
  };
  return { mine: of(userId), partner: of(partnerId) };
}

export function isEvening(couple: Pick<Couple, 'timezone'> & RitualClock, now: Date): boolean {
  const day = coupleDay(now, couple.timezone);
  return localTime(now, couple.timezone) >= effectiveRitualTime(couple, day);
}

/** Assign today's question if needed (used by the ritual cron). */
export async function ensureQuestion(coupleId: string, day: string): Promise<void> {
  await questionFor(coupleId, day, true);
}

async function questionFor(
  coupleId: string,
  day: string,
  assign: boolean,
): Promise<{ q: Question; numero: number } | null> {
  let row = await prisma.dailyQuestion.findUnique({ where: { coupleId_day: { coupleId, day } } });
  if (!row && assign) {
    const talk = await prisma.lifeProject.findFirst({
      where: { coupleId, discuss: true },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, type: true },
    });
    if (talk) {
      // « Ne parliamo »: tonight's question is about that project, once.
      await prisma.$transaction(async (tx) => {
        const q = getProjectQuestion(talk.type as ProjectType);
        const created = await tx.dailyQuestion.createMany({
          data: [{ coupleId, day, questionId: q.id }],
          skipDuplicates: true,
        });
        if (created.count === 1)
          await tx.lifeProject.update({ where: { id: talk.id }, data: { discuss: false } });
      });
    } else {
      const [asked, theme] = await Promise.all([
        prisma.dailyQuestion.findMany({
          where: { coupleId },
          orderBy: { day: 'asc' },
          select: { questionId: true },
        }),
        journeyThemeOn(coupleId, day),
      ]);
      const q = chooseQuestion(
        asked.map((a) => a.questionId),
        { day, theme },
      );
      await prisma.dailyQuestion.createMany({
        data: [{ coupleId, day, questionId: q.id }],
        skipDuplicates: true,
      });
    }
    row = await prisma.dailyQuestion.findUnique({ where: { coupleId_day: { coupleId, day } } });
  }
  if (!row) return null;
  const q = getQuestion(row.questionId);
  if (!q) return null;
  const numero = await prisma.dailyQuestion.count({ where: { coupleId, day: { lte: day } } });
  return { q, numero };
}

/** The golden rule, in one place. */
function answersView(
  mine: Answer | undefined,
  theirs: Answer | undefined,
): { mine: TodayDTO['mine']; partnerText?: string; partnerAnswered: boolean } {
  const view: { mine: TodayDTO['mine']; partnerText?: string; partnerAnswered: boolean } = {
    mine: mine ? { text: mine.text, sealedAt: mine.sealedAt.toISOString() } : null,
    partnerAnswered: !!theirs,
  };
  if (mine && theirs) view.partnerText = theirs.text;
  return view;
}

export async function buildToday(userId: string, now = new Date()): Promise<TodayDTO> {
  const ctx = await loadCoupleContext(userId);
  return todayFor(ctx, now);
}

async function todayFor(ctx: CoupleContext, now: Date): Promise<TodayDTO> {
  const { couple, partnerId } = ctx;
  const day = coupleDay(now, couple.timezone);
  const evening = isEvening(couple, now);
  const [question, answers, partner, mood, tiPenso, diary, journey, reactions] = await Promise.all([
    questionFor(couple.id, day, evening),
    prisma.answer.findMany({ where: { coupleId: couple.id, day } }),
    prisma.user.findUnique({ where: { id: partnerId }, select: { firstName: true } }),
    moodBlock(ctx, day),
    heartOfDay(ctx, day),
    diaryFor(ctx, day),
    journeyFor(couple.id, day),
    prisma.reaction.findMany({
      where: { coupleId: couple.id, day },
      select: { userId: true, kind: true },
    }),
  ]);
  const view = answersView(
    answers.find((a) => a.userId === ctx.userId),
    answers.find((a) => a.userId === partnerId),
  );
  const partnerDto: TodayDTO['partner'] = {
    firstName: partner?.firstName ?? null,
    hasAnswered: view.partnerAnswered,
  };
  if (view.partnerText !== undefined) partnerDto.text = view.partnerText;
  const dto: TodayDTO = {
    day,
    phase: evening ? 'EVENING' : 'MORNING',
    ritualTime: effectiveRitualTime(couple, day),
    question: question
      ? { numero: question.numero, tema: question.q.tema, testo: question.q.testo }
      : null,
    mine: view.mine,
    partner: partnerDto,
    mood,
    tiPenso,
    flame: diary.flame,
    couple: {
      daysTogether: couple.startedAt ? daysBetween(couple.startedAt, day) + 1 : 1,
      evenings: diary.evenings,
    },
    week: diary.week,
    lastHeart: diary.lastHeart,
    journey,
  };
  if (view.partnerText !== undefined)
    dto.reactions = reactionsView(reactions, ctx.userId, partnerId);
  return dto;
}

export interface SealInput {
  day: string;
  text: string;
  clientId: string;
}

export interface SealResult {
  created: boolean;
  coupleId: string;
  today: TodayDTO;
}

export async function sealAnswer(
  userId: string,
  input: SealInput,
  now = new Date(),
): Promise<SealResult> {
  const text = input.text.trim();
  if (!text || text.length > 5000) throw new RitualError('INVALID_INPUT');
  const ctx = await loadCoupleContext(userId);
  const { couple, partnerId } = ctx;
  const today = coupleDay(now, couple.timezone);

  // A resend of an answer already saved (the reply was lost on the way) is
  // recognised first, even days later: it must never come back as « lost ».
  const replay = await prisma.answer.findUnique({ where: { clientId: input.clientId } });
  if (replay) {
    if (replay.userId !== userId) throw new RitualError('INVALID_INPUT');
    return { created: false, coupleId: couple.id, today: await todayFor(ctx, now) };
  }
  if (input.day !== today && input.day !== previousDay(today)) throw new RitualError('INVALID_DAY');

  const question = await prisma.dailyQuestion.findUnique({
    where: { coupleId_day: { coupleId: couple.id, day: input.day } },
  });
  if (!question) {
    // Today's question opens at the ritual time; yesterday's must have been asked.
    if (input.day === today && isEvening(couple, now)) await questionFor(couple.id, today, true);
    else throw new RitualError(input.day === today ? 'NOT_YET' : 'INVALID_DAY');
  }

  const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
  try {
    await prisma.$transaction(async (tx) => {
      // Both sealing in the same second: the lock lets the second one see the
      // first, so that exactly one of them hears « tocca a te ».
      const evening = `answers:${couple.id}:${input.day}`;
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', evening);
      await tx.answer.create({
        data: { coupleId: couple.id, day: input.day, userId, text, clientId: input.clientId },
      });
      await markDay(tx, couple.id, input.day, userId, true);
      const second = await tx.answer.count({
        where: { coupleId: couple.id, day: input.day, userId: partnerId },
      });
      await enqueuePush(tx, {
        userId: partnerId,
        kind: second ? 'answers_open' : 'partner_answered',
        dedupeKey: `${second ? 'open' : 'answered'}:${couple.id}:${input.day}:${partnerId}`,
        nome: me?.firstName ?? null,
        scheduledAt: now,
      });
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const same = await prisma.answer.findUnique({ where: { clientId: input.clientId } });
      if (same?.userId === userId)
        return { created: false, coupleId: couple.id, today: await todayFor(ctx, now) };
      throw new RitualError('ALREADY_SEALED');
    }
    throw err;
  }
  return { created: true, coupleId: couple.id, today: await todayFor(ctx, now) };
}

/** What the caller may read of these past evenings, each with its number. */
export async function readEvenings(
  { couple, userId, partnerId }: CoupleContext,
  rows: { day: string; questionId: string }[],
): Promise<ArchiveItem[]> {
  const days = rows.map((r) => r.day);
  const [numbered, answers, reactions] = await Promise.all([
    prisma.dailyQuestion.findMany({
      where: { coupleId: couple.id },
      orderBy: { day: 'asc' },
      select: { day: true },
    }),
    prisma.answer.findMany({ where: { coupleId: couple.id, day: { in: days } } }),
    prisma.reaction.findMany({
      where: { coupleId: couple.id, day: { in: days } },
      select: { day: true, userId: true, kind: true },
    }),
  ]);
  const numeroOf = new Map(numbered.map((r, i) => [r.day, i + 1]));
  return rows.map((r): ArchiveItem => {
    const q = getQuestion(r.questionId);
    const view = answersView(
      answers.find((a) => a.day === r.day && a.userId === userId),
      answers.find((a) => a.day === r.day && a.userId === partnerId),
    );
    const item: ArchiveItem = {
      day: r.day,
      numero: numeroOf.get(r.day) ?? 0,
      tema: q?.tema ?? '',
      testo: q?.testo ?? '',
    };
    if (view.mine) item.mine = view.mine.text;
    if (view.partnerText !== undefined) {
      item.partner = view.partnerText;
      item.reactions = reactionsView(
        reactions.filter((x) => x.day === r.day),
        userId,
        partnerId,
      );
    }
    return item;
  });
}

export async function listArchive(
  userId: string,
  opts: { tema?: string; cursor?: string; limit?: number },
  now = new Date(),
): Promise<{
  items: ArchiveItem[];
  nextCursor: string | null;
  stats: { together: number; streak: number };
}> {
  const ctx = await loadCoupleContext(userId);
  const { couple } = ctx;
  const today = coupleDay(now, couple.timezone);
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const rows = await prisma.dailyQuestion.findMany({
    where: {
      coupleId: couple.id,
      day: { lt: opts.cursor && opts.cursor < today ? opts.cursor : today },
    },
    orderBy: { day: 'desc' },
  });
  const matching = rows.filter((r) => !opts.tema || getQuestion(r.questionId)?.tema === opts.tema);
  const page = matching.slice(0, limit);
  const [items, diary] = await Promise.all([readEvenings(ctx, page), diaryFor(ctx, today)]);
  return {
    items,
    nextCursor: matching.length > limit ? page[page.length - 1]!.day : null,
    stats: { together: diary.evenings, streak: diary.flame.streak },
  };
}

/**
 * A reaction to the partner's answer of `day` (today or an archived day), or
 * `null` to take it back. Only once both answers are sealed: before that,
 * there is nothing to react to (golden rule).
 */
export async function setReaction(
  userId: string,
  input: { day: string; kind: ReactionKind | null },
  now = new Date(),
): Promise<ReactionsDTO> {
  const { couple, partnerId } = await loadCoupleContext(userId);
  const today = coupleDay(now, couple.timezone);
  if (input.day > today) throw new RitualError('INVALID_DAY');
  const sealed = await prisma.answer.count({
    where: { coupleId: couple.id, day: input.day, userId: { in: [userId, partnerId] } },
  });
  if (sealed < 2) throw new RitualError('NOT_YET');
  const key = { coupleId_day_userId: { coupleId: couple.id, day: input.day, userId } };
  if (input.kind === null) {
    await prisma.reaction.deleteMany({ where: { coupleId: couple.id, day: input.day, userId } });
  } else {
    const kind = input.kind;
    const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
    await prisma.$transaction(async (tx) => {
      await tx.reaction.upsert({
        where: key,
        create: { coupleId: couple.id, day: input.day, userId, kind },
        update: { kind },
      });
      // Once per day: changing one's mind does not ring the partner again.
      await enqueuePush(tx, {
        userId: partnerId,
        kind: 'partner_reacted',
        dedupeKey: `reaction:${couple.id}:${input.day}:${userId}`,
        nome: me?.firstName ?? null,
        scheduledAt: now,
      });
    });
  }
  const rows = await prisma.reaction.findMany({
    where: { coupleId: couple.id, day: input.day },
    select: { userId: true, kind: true },
  });
  return reactionsView(rows, userId, partnerId);
}
