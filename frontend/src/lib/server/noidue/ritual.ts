// Le rituel du soir : question du jour, réponses scellées, archive.
//
// RÈGLE D'OR : le texte de la réponse du partenaire ne quitte jamais le
// serveur tant que l'appelant n'a pas scellé la sienne pour ce jour-là —
// ni texte, ni longueur, ni heure. Tout passe par `answersView()`.
import 'server-only';
import { Prisma, type Answer, type Couple } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { loadCoupleContext, type CoupleContext } from './couple';
import { getQuestion, getQuestions, type Question } from './content';
import { coupleDay, daysBetween, localTime, previousDay } from './day';
import { enqueuePush } from './push';
import type { ArchiveItem, FlameDTO, MoodBlock, TodayDTO } from './types';

export type RitualErrorCode = 'NOT_YET' | 'ALREADY_SEALED' | 'INVALID_DAY' | 'INVALID_INPUT';
export const RITUAL_ERROR_STATUS: Record<RitualErrorCode, number> = {
  NOT_YET: 409,
  ALREADY_SEALED: 409,
  INVALID_DAY: 400,
  INVALID_INPUT: 400,
};

export class RitualError extends Error {
  constructor(public readonly code: RitualErrorCode) {
    super(code);
  }
}

/** Mood and flame blocks of Oggi, plugged in by mood.ts (Task 7). */
export interface TodayExtras {
  mood: (ctx: CoupleContext, day: string) => Promise<MoodBlock | null>;
  flame: (ctx: CoupleContext, day: string) => Promise<FlameDTO | null>;
}
const extras: TodayExtras = { mood: async () => null, flame: async () => null };
export function registerTodayExtras(e: Partial<TodayExtras>): void {
  Object.assign(extras, e);
}

type Tx = Prisma.TransactionClient;

export function isEvening(couple: Pick<Couple, 'timezone' | 'ritualTime'>, now: Date): boolean {
  return localTime(now, couple.timezone) >= couple.ritualTime;
}

/** Record that `userId` took part in `day` (and answered, if so), atomically. */
export async function markDay(
  tx: Tx | typeof prisma,
  coupleId: string,
  day: string,
  userId: string,
  answered: boolean,
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO "DayRecord" ("coupleId", "day", "presentUserIds", "answeredUserIds")
    VALUES (${coupleId}, ${day}, ARRAY[${userId}]::text[], ${answered ? [userId] : []}::text[])
    ON CONFLICT ("coupleId", "day") DO UPDATE SET
      "presentUserIds" = ARRAY(SELECT DISTINCT unnest("DayRecord"."presentUserIds" || EXCLUDED."presentUserIds")),
      "answeredUserIds" = ARRAY(SELECT DISTINCT unnest("DayRecord"."answeredUserIds" || EXCLUDED."answeredUserIds"))`;
}

/** Least-asked question first, then catalogue order: no repeat before the catalogue is used up. */
function pickQuestion(asked: string[]): Question {
  const counts = new Map<string, number>();
  for (const id of asked) counts.set(id, (counts.get(id) ?? 0) + 1);
  const qs = getQuestions();
  let best = qs[0]!;
  for (const q of qs) if ((counts.get(q.id) ?? 0) < (counts.get(best.id) ?? 0)) best = q;
  return best;
}

async function questionFor(
  coupleId: string,
  day: string,
  assign: boolean,
): Promise<{ q: Question; numero: number } | null> {
  let row = await prisma.dailyQuestion.findUnique({ where: { coupleId_day: { coupleId, day } } });
  if (!row && assign) {
    const asked = await prisma.dailyQuestion.findMany({
      where: { coupleId },
      select: { questionId: true },
    });
    const q = pickQuestion(asked.map((a) => a.questionId));
    await prisma.dailyQuestion.createMany({
      data: [{ coupleId, day, questionId: q.id }],
      skipDuplicates: true,
    });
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
  const [question, answers, partner, mood, flame] = await Promise.all([
    questionFor(couple.id, day, evening),
    prisma.answer.findMany({ where: { coupleId: couple.id, day } }),
    prisma.user.findUnique({ where: { id: partnerId }, select: { firstName: true } }),
    extras.mood(ctx, day),
    extras.flame(ctx, day),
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
  return {
    day,
    phase: evening ? 'EVENING' : 'MORNING',
    ritualTime: couple.ritualTime,
    question: question
      ? { numero: question.numero, tema: question.q.tema, testo: question.q.testo }
      : null,
    mine: view.mine,
    partner: partnerDto,
    mood,
    flame,
    couple: { daysTogether: couple.startedAt ? daysBetween(couple.startedAt, day) + 1 : 1 },
  };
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
  if (input.day !== today && input.day !== previousDay(today)) throw new RitualError('INVALID_DAY');

  const replay = await prisma.answer.findUnique({ where: { clientId: input.clientId } });
  if (replay) {
    if (replay.userId !== userId) throw new RitualError('INVALID_INPUT');
    return { created: false, coupleId: couple.id, today: await todayFor(ctx, now) };
  }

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
      await tx.answer.create({
        data: { coupleId: couple.id, day: input.day, userId, text, clientId: input.clientId },
      });
      await markDay(tx, couple.id, input.day, userId, true);
      await enqueuePush(tx, {
        userId: partnerId,
        kind: 'partner_answered',
        dedupeKey: `answered:${couple.id}:${input.day}:${partnerId}`,
        nome: me?.firstName ?? null,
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

export async function listArchive(
  userId: string,
  opts: { tema?: string; cursor?: string; limit?: number },
  now = new Date(),
): Promise<{ items: ArchiveItem[]; nextCursor: string | null }> {
  const { couple, partnerId } = await loadCoupleContext(userId);
  const today = coupleDay(now, couple.timezone);
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const rows = await prisma.dailyQuestion.findMany({
    where: {
      coupleId: couple.id,
      day: { lt: opts.cursor && opts.cursor < today ? opts.cursor : today },
    },
    orderBy: { day: 'desc' },
  });
  const numbered = await prisma.dailyQuestion.findMany({
    where: { coupleId: couple.id },
    orderBy: { day: 'asc' },
    select: { day: true },
  });
  const numeroOf = new Map(numbered.map((r, i) => [r.day, i + 1]));
  const matching = rows.filter((r) => !opts.tema || getQuestion(r.questionId)?.tema === opts.tema);
  const page = matching.slice(0, limit);
  const answers = await prisma.answer.findMany({
    where: { coupleId: couple.id, day: { in: page.map((r) => r.day) } },
  });
  const items = page.map((r): ArchiveItem => {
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
    if (view.partnerText !== undefined) item.partner = view.partnerText;
    return item;
  });
  return { items, nextCursor: matching.length > limit ? page[page.length - 1]!.day : null };
}
