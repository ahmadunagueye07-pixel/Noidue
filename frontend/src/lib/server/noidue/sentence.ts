// « La frase a metà » : du mercredi soir au dimanche, une phrase écrite à deux.
// L'un des deux commence, l'autre finit, sans se voir. Entière, elle est
// l'ourlet doré du cœur de la semaine ; sans elle, on n'en dit rien.
//
// RÈGLE D'OR : comme une réponse, la moitié du partenaire ne quitte jamais le
// serveur tant que la mienne n'est pas scellée. Tout passe par `sentenceOf()`.
import 'server-only';
import { Prisma, type SentenceHalf } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { loadCoupleContext, type CoupleContext } from './couple';
import { addDays, coupleDay, weekStart } from './day';
import { enqueuePush } from './push';
import { RitualError } from './ritual-error';
import { isEvening } from './ritual-time';
import { cleanHalf, PROMPTS, weekPrompt, wholeOf, type Prompt } from './sentence-content';
import type { NoidueExport, SentenceDTO } from './types';

/** From Wednesday, with the question of the evening, to Sunday night. */
function isOpen(couple: CoupleContext['couple'], now: Date): boolean {
  const day = coupleDay(now, couple.timezone);
  const wednesday = addDays(weekStart(day), 2);
  return day > wednesday || (day === wednesday && isEvening(couple, now));
}

type Begun = Pick<SentenceHalf, 'promptId' | 'first'>;

/** The words of the sentence and my place in it: a half already written decides them. */
function partOf(
  ctx: CoupleContext,
  week: string,
  mine: Begun | null | undefined,
  theirs: Begun | null | undefined,
): { prompt: Prompt; first: boolean } {
  const given = weekPrompt(week);
  const begun = mine ?? theirs;
  return {
    prompt: PROMPTS.find((p) => p.id === begun?.promptId) ?? given.prompt,
    first: mine ? mine.first : theirs ? !theirs.first : ctx.opener === given.openerBegins,
  };
}

const starterOf = (prompt: Prompt, first: boolean) => (first ? prompt.start : prompt.end);

/** Two halves in the order they are read, and the moment the second one came. */
function together(a: SentenceHalf, b: SentenceHalf) {
  const [first, second] = a.first ? [a, b] : [b, a];
  return {
    halves: [first.text, second.text] as const,
    sealedAt: a.sealedAt > b.sealedAt ? a.sealedAt : b.sealedAt,
  };
}

/** The sentence of a week, as the caller may read it; null when there is none to speak of. */
export async function sentenceOf(
  ctx: CoupleContext,
  week: string,
  now: Date,
): Promise<SentenceDTO | null> {
  const { couple, userId, partnerId } = ctx;
  const current = week === weekStart(coupleDay(now, couple.timezone));
  if (current && !isOpen(couple, now)) return null;
  const halves = await prisma.sentenceHalf.findMany({ where: { coupleId: couple.id, week } });
  const mine = halves.find((h) => h.userId === userId);
  const theirs = halves.find((h) => h.userId === partnerId);
  const both = mine && theirs && together(mine, theirs);
  if (!current && !both) return null;
  const { prompt, first } = partOf(ctx, week, mine, theirs);
  return {
    week,
    first,
    starter: starterOf(prompt, first),
    mine: mine?.text ?? null,
    partnerSealed: !!theirs,
    whole: both
      ? { text: wholeOf(prompt, ...both.halves), day: coupleDay(both.sealedAt, couple.timezone) }
      : null,
  };
}

/** What the image of a sentence is drawn from; null while a half is missing. */
export async function wholeSentence(
  { couple }: CoupleContext,
  week: string,
): Promise<{ prompt: Prompt; halves: readonly [string, string]; day: string } | null> {
  const [a, b] = await prisma.sentenceHalf.findMany({ where: { coupleId: couple.id, week } });
  const prompt = PROMPTS.find((p) => p.id === a?.promptId);
  if (!a || !b || !prompt) return null;
  const { halves, sealedAt } = together(a, b);
  return { prompt, halves, day: coupleDay(sealedAt, couple.timezone) };
}

/** The weeks whose sentence is whole: their heart has its hem. */
export async function hemmedWeeks(coupleId: string, weeks?: string[]): Promise<Set<string>> {
  const rows = await prisma.sentenceHalf.groupBy({
    by: ['week'],
    where: { coupleId, ...(weeks ? { week: { in: weeks } } : {}) },
    _count: { _all: true },
  });
  return new Set(rows.filter((r) => r._count._all === 2).map((r) => r.week));
}

export interface HalfInput {
  /** The Monday of its week. */
  week: string;
  text: string;
  clientId: string;
}

/** This very send has already arrived. */
async function arrived(userId: string, clientId: string): Promise<boolean> {
  const half = await prisma.sentenceHalf.findUnique({
    where: { clientId },
    select: { userId: true },
  });
  if (half && half.userId !== userId) throw new RitualError('INVALID_INPUT');
  return !!half;
}

/** « Sigilla la mia metà » : for good, and once. */
export async function sealHalf(
  userId: string,
  input: HalfInput,
  now = new Date(),
): Promise<{ created: boolean }> {
  const text = cleanHalf(input.text);
  if (!text) throw new RitualError('INVALID_INPUT');
  const ctx = await loadCoupleContext(userId);
  const { couple, partnerId } = ctx;
  if (await arrived(userId, input.clientId)) return { created: false };

  const today = coupleDay(now, couple.timezone);
  const monday = weekStart(today);
  if (input.week === monday) {
    if (!isOpen(couple, now)) throw new RitualError('NOT_YET');
  } else if (
    // Last week's still arrives on Monday: it may have left before midnight.
    today !== monday ||
    input.week !== addDays(monday, -7) ||
    input.week < weekStart(couple.startedAt ?? today)
  ) {
    throw new RitualError('INVALID_DAY');
  }

  const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
  try {
    await prisma.$transaction(async (tx) => {
      // Both sealing in the same second: the second one waits, then sees the
      // first. Never two beginnings, and one of them hears « è intera ».
      const sentence = `sentence:${couple.id}:${input.week}`;
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', sentence);
      const theirs = await tx.sentenceHalf.findUnique({
        where: {
          coupleId_week_userId: { coupleId: couple.id, week: input.week, userId: partnerId },
        },
      });
      const { prompt, first } = partOf(ctx, input.week, null, theirs);
      await tx.sentenceHalf.create({
        data: {
          coupleId: couple.id,
          week: input.week,
          userId,
          promptId: prompt.id,
          first,
          text,
          clientId: input.clientId,
          sealedAt: now,
        },
      });
      await enqueuePush(tx, {
        userId: partnerId,
        kind: theirs ? 'sentence_ready' : 'sentence_turn',
        dedupeKey: `${sentence}:${theirs ? 'ready' : 'turn'}`,
        nome: me?.firstName ?? null,
        scheduledAt: now,
      });
    });
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') throw err;
    if (await arrived(userId, input.clientId)) return { created: false };
    throw new RitualError('ALREADY_SEALED');
  }
  return { created: true };
}

/** What leaves with « Scarica i vostri ricordi »: my halves, and each whole sentence of mine. */
export function exportSentences(
  halves: SentenceHalf[],
  userId: string,
): NonNullable<NoidueExport['sentences']> {
  return halves.flatMap((mine) => {
    const prompt = PROMPTS.find((p) => p.id === mine.promptId);
    if (mine.userId !== userId || !prompt) return [];
    const theirs = halves.find((h) => h.week === mine.week && h.userId !== userId);
    return [
      {
        week: mine.week,
        mine: `${starterOf(prompt, mine.first)} ${mine.text}`,
        ...(theirs ? { whole: wholeOf(prompt, ...together(mine, theirs).halves) } : {}),
      },
    ];
  });
}
