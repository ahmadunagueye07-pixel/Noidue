// Les codes Premium de la bêta : le porteur les crée, un couple testeur en tape
// un dans l'app, et Premium s'ouvre pour les deux. On garde qu'un code a servi
// et jusqu'à quand, jamais à qui.
import 'server-only';
import { randomInt } from 'node:crypto';
import { CODE_LETTERS, codeStatus, type CodeStatus } from '@/lib/admin/coupon-rules';
import { prisma } from '@/lib/server/prisma';
import { CoupleError } from '../couple';
import { addDays, addMonths, coupleDay, instantAt } from '../day';
import { adminDay } from './counters';
import { AdminError } from './admin-error';

const PREFIX = 'ND-BETA-';
/** A code waits two weeks for somebody to type it. */
const DAYS = 14;
/** « Nouveau »: the last batch, for an hour. */
const NEW_MS = 60 * 60_000;

export type PremiumCodeErrorCode = 'CODE_UNKNOWN' | 'CODE_USED' | 'CODE_OFF' | 'CODE_EXPIRED';
export const PREMIUM_CODE_STATUS: Record<PremiumCodeErrorCode, number> = {
  CODE_UNKNOWN: 404,
  CODE_USED: 409,
  CODE_OFF: 409,
  CODE_EXPIRED: 410,
};
export class PremiumCodeError extends Error {
  constructor(public readonly code: PremiumCodeErrorCode) {
    super(code);
  }
}

export interface CodeView {
  code: string;
  months: number;
  lastDay: string;
  status: CodeStatus;
  /** Day, in Rome, until which it opened Premium. */
  premiumUntil: string | null;
}

export async function listCodes(now = new Date()): Promise<CodeView[]> {
  const today = adminDay(now);
  const rows = await prisma.premiumCode.findMany({
    orderBy: [{ createdAt: 'desc' }, { code: 'asc' }],
  });
  const latest = rows[0]?.createdAt.getTime() ?? 0;
  const recent = now.getTime() - latest < NEW_MS;
  return rows.map((c) => ({
    code: c.code,
    months: c.months,
    lastDay: c.lastDay,
    status: codeStatus(
      {
        lastDay: c.lastDay,
        off: c.offAt !== null,
        used: c.usedAt !== null,
        latest: recent && c.createdAt.getTime() === latest,
      },
      today,
    ),
    premiumUntil: c.premiumUntil && adminDay(c.premiumUntil),
  }));
}

const drawn = (): string =>
  PREFIX + Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');

export async function createCodes(
  count: number,
  months: number,
  now = new Date(),
): Promise<string[]> {
  const lastDay = addDays(adminDay(now), DAYS);
  const made: string[] = [];
  // A code drawn twice is skipped, and another one is drawn.
  for (let tries = 0; made.length < count && tries < 20; tries++) {
    const rows = await prisma.premiumCode.createManyAndReturn({
      data: Array.from({ length: count - made.length }, () => ({
        code: drawn(),
        months,
        lastDay,
        createdAt: now,
      })),
      skipDuplicates: true,
      select: { code: true },
    });
    made.push(...rows.map((r) => r.code));
  }
  return made;
}

/** Off: nobody can use it any more. On again: as before. */
export async function switchCode(code: string, on: boolean, now = new Date()): Promise<void> {
  const { count } = await prisma.premiumCode.updateMany({
    where: { code, usedAt: null },
    data: { offAt: on ? null : now },
  });
  if (count > 0) return;
  const known = await prisma.premiumCode.count({ where: { code } });
  throw known ? new AdminError('CODE_USED', 409) : new AdminError('NOT_FOUND', 404);
}

/** « nd beta 7k2m » → « ND-BETA-7K2M ». */
function written(raw: string): string {
  const letters = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return letters.startsWith('NDBETA') ? PREFIX + letters.slice(6) : letters;
}

/** The end of `day`, on the clocks of `timeZone`. */
const endOf = (day: string, timeZone: string): Date =>
  new Date(instantAt(addDays(day, 1), '00:00', timeZone).getTime() - 1);

/** Opens Premium for the couple; `premiumUntil` is its last day, on their clocks. */
export async function redeemCode(
  userId: string,
  raw: string,
  now = new Date(),
): Promise<{ premiumUntil: string }> {
  const code = written(raw);
  return prisma.$transaction(async (tx) => {
    // The two typing at the same moment wait for each other here.
    const [couple] = await tx.$queryRaw<
      {
        id: string;
        timezone: string;
        premiumUntil: Date | null;
        trialEndsAt: Date | null;
        closedAt: Date | null;
      }[]
    >`
      SELECT c."id", c."timezone", c."premiumUntil", c."trialEndsAt", c."closedAt"
      FROM "Couple" c JOIN "CoupleMember" m ON m."coupleId" = c."id"
      WHERE m."userId" = ${userId}
      FOR UPDATE OF c`;
    if (!couple) throw new CoupleError('NO_COUPLE');
    if (couple.closedAt) throw new CoupleError('COUPLE_CLOSED');

    const [taken] = await tx.$queryRaw<{ id: string; months: number }[]>`
      UPDATE "PremiumCode" SET "usedAt" = ${now}
      WHERE "code" = ${code} AND "usedAt" IS NULL AND "offAt" IS NULL AND "lastDay" >= ${adminDay(now)}
      RETURNING "id", "months"`;
    if (!taken) {
      const known = await tx.premiumCode.findUnique({ where: { code } });
      if (!known) throw new PremiumCodeError('CODE_UNKNOWN');
      // My partner typed it too, or its answer never reached this phone: the
      // Premium it opened still runs here, so it is good news, told again.
      const same = known.premiumUntil?.getTime() === couple.premiumUntil?.getTime();
      if (known.premiumUntil && known.premiumUntil > now && same)
        return { premiumUntil: coupleDay(known.premiumUntil, couple.timezone) };
      if (known.usedAt) throw new PremiumCodeError('CODE_USED');
      throw new PremiumCodeError(known.offAt ? 'CODE_OFF' : 'CODE_EXPIRED');
    }

    // After what they already have: a trial or a Premium still running.
    const from = Math.max(
      now.getTime(),
      couple.premiumUntil?.getTime() ?? 0,
      couple.trialEndsAt?.getTime() ?? 0,
    );
    const lastDay = addMonths(coupleDay(new Date(from), couple.timezone), taken.months);
    const premiumUntil = endOf(lastDay, couple.timezone);
    await tx.couple.update({ where: { id: couple.id }, data: { premiumUntil } });
    await tx.premiumCode.update({ where: { id: taken.id }, data: { premiumUntil } });
    return { premiumUntil: lastDay };
  });
}
