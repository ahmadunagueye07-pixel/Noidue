// Suppressions dans le stockage, en « boîte d'envoi » : la ligne StoragePurge
// est écrite dans la transaction qui efface en base (un souvenir, un espace,
// un compte), puis vidée juste après la réponse et par le cron du soir. Un
// stockage indisponible à ce moment-là ne laisse donc jamais de fichier
// orphelin : on réessaie au passage suivant.
import 'server-only';
import { after } from 'next/server';
import type { Prisma } from '@prisma/client';
import { createLogger } from '@/lib/server/logger';
import { prisma } from '@/lib/server/prisma';
import { couplePrefix, storage } from './storage';

const log = createLogger();

/** Keys listed and deleted per purge row and per pass. */
const PAGE = 1000;
/** Deletions sent to the storage at once. */
const PARALLEL = 8;

type PurgeTx = Pick<Prisma.TransactionClient, 'storagePurge'>;

/** An empty or short prefix would empty the whole bucket, or a whole space. */
function checkPrefix(prefix: string): void {
  if (!prefix.endsWith('/') || prefix.length < 10) throw new Error('unsafe purge prefix');
}

export async function enqueuePurge(tx: PurgeTx, prefix: string): Promise<void> {
  checkPrefix(prefix);
  await tx.storagePurge.create({ data: { prefix } });
}

/** Several prefixes in one write. */
export async function enqueuePurges(tx: PurgeTx, prefixes: string[]): Promise<void> {
  prefixes.forEach(checkPrefix);
  if (prefixes.length)
    await tx.storagePurge.createMany({ data: prefixes.map((prefix) => ({ prefix })) });
}

/** Everything a couple space put in storage, for a space being erased. */
export function enqueueCouplePurge(tx: PurgeTx, coupleId: string): Promise<void> {
  return enqueuePurge(tx, couplePrefix(coupleId));
}

/**
 * Deletes the objects under each pending prefix (fewest failures first, then
 * oldest, so a prefix that keeps failing never blocks the others). A prefix
 * with more keys than one page, or cut by the time budget, stays queued for
 * the next pass. Returns the number of prefixes fully cleared.
 */
export async function drainStoragePurges(
  opts: { limit?: number; budgetMs?: number } = {},
): Promise<number> {
  const st = storage();
  if (!st) return 0;
  const stopAt = Date.now() + (opts.budgetMs ?? 20_000);
  const rows = await prisma.storagePurge.findMany({
    orderBy: [{ attempts: 'asc' }, { createdAt: 'asc' }],
    take: opts.limit ?? 25,
  });
  let cleared = 0;
  for (const row of rows) {
    if (Date.now() > stopAt) break;
    try {
      const keys = await st.list(row.prefix, PAGE);
      let done = keys.length < PAGE;
      for (let i = 0; i < keys.length; i += PARALLEL) {
        if (Date.now() > stopAt) {
          done = false;
          break;
        }
        await Promise.all(keys.slice(i, i + PARALLEL).map((key) => st.deleteKey(key)));
      }
      if (done) {
        await prisma.storagePurge.deleteMany({ where: { id: row.id } });
        cleared++;
      }
    } catch (err) {
      await prisma.storagePurge.updateMany({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      log.warn('storage: purge postponed', {
        id: row.id,
        attempts: row.attempts + 1,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return cleared;
}

/**
 * Drain once the response is sent (Vercel keeps the function alive for it).
 * Outside a request (scripts, tests) it simply runs now, in the background.
 */
export function drainSoon(): void {
  const run = () =>
    drainStoragePurges().then(
      () => undefined,
      (err: unknown) =>
        log.warn('storage: drain failed', { error: err instanceof Error ? err.name : 'unknown' }),
    );
  try {
    after(run);
  } catch {
    void run();
  }
}
