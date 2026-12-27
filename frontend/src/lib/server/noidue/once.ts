// Un ajout dont la réponse s'est perdue en route (un tunnel, un ascenseur) est
// renvoyé par le téléphone avec la même marque (`clientId`) : il ne compte
// qu'une fois. Les réponses du soir et les humeurs ont déjà la leur.
import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';

/** Far longer than a phone tries the same thing again (10 minutes). */
const KEEP_MS = 2 * 24 * 60 * 60_000;

/**
 * In the transaction that adds something, before it does: null the first time;
 * else the id of what that first time wrote, and there is nothing more to add.
 * Two at the same moment: the second waits until the first is saved, or undone.
 *
 * The caller checks first that `userId` may write there: a mark proves nothing.
 */
export async function sentBefore(
  tx: Prisma.TransactionClient,
  userId: string,
  clientId: string | undefined,
  refId: string,
): Promise<string | null> {
  if (!clientId) return null; // an app from before the marks
  const { count } = await tx.clientWrite.createMany({
    data: [{ userId, clientId, refId }],
    skipDuplicates: true,
  });
  if (count) return null;
  const first = await tx.clientWrite.findUniqueOrThrow({
    where: { userId_clientId: { userId, clientId } },
    select: { refId: true },
  });
  return first.refId;
}

export async function purgeOldMarks(now = new Date()): Promise<number> {
  const old = { lt: new Date(now.getTime() - KEEP_MS) };
  const [writes, reports] = await Promise.all([
    prisma.clientWrite.deleteMany({ where: { createdAt: old } }),
    prisma.appReport.deleteMany({ where: { at: old } }),
  ]);
  return writes.count + reports.count;
}
