// Envoi des notifications Noidue (service push d'Expo) et horloge du rituel.
import 'server-only';
import { prisma } from '@/lib/server/prisma';
import { createLogger } from '@/lib/server/logger';
import { coupleDay, localTime } from './day';
import { enqueuePush } from './push';
import { ensureQuestion } from './ritual';

const log = createLogger();
const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_ATTEMPTS = 5;
const BACKOFF_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];
const STUCK_MS = 2 * 60_000;
const REMINDER_AT = '22:30';
const QUIET_FROM = '23:30';

export interface DrainDeps {
  fetch?: typeof fetch;
  now?: Date;
  limit?: number;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  details?: { error?: string };
}

export async function drainPushJobs(
  deps: DrainDeps = {},
): Promise<{ sent: number; failed: number; dead: number }> {
  const now = deps.now ?? new Date();
  const doFetch = deps.fetch ?? fetch;
  const limit = Math.min(deps.limit ?? 100, 100);

  // A drain that died mid-flight leaves rows SENDING: give them back.
  await prisma.pushJob.updateMany({
    where: { status: 'SENDING', scheduledAt: { lt: new Date(now.getTime() - STUCK_MS) } },
    data: { status: 'PENDING' },
  });

  const candidates = await prisma.pushJob.findMany({
    where: { status: 'PENDING', scheduledAt: { lte: now } },
    orderBy: { scheduledAt: 'asc' },
    take: limit,
    select: { id: true },
  });
  if (candidates.length === 0) return { sent: 0, failed: 0, dead: 0 };
  const ids = candidates.map((c) => c.id);
  // Claim: concurrent drains (cron + inline) never send the same row twice.
  const claimToken = new Date(now.getTime());
  await prisma.pushJob.updateMany({
    where: { id: { in: ids }, status: 'PENDING' },
    data: { status: 'SENDING', scheduledAt: claimToken, attempts: { increment: 1 } },
  });
  const jobs = await prisma.pushJob.findMany({
    where: { id: { in: ids }, status: 'SENDING', scheduledAt: claimToken },
  });
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(jobs.map((j) => j.userId))] } },
    select: { id: true, pushToken: true },
  });
  const tokenOf = new Map(users.map((u) => [u.id, u.pushToken]));

  const withToken = jobs.filter((j) => tokenOf.get(j.userId));
  const withoutToken = jobs.filter((j) => !tokenOf.get(j.userId));
  if (withoutToken.length) {
    await prisma.pushJob.updateMany({
      where: { id: { in: withoutToken.map((j) => j.id) } },
      data: { status: 'SENT', sentAt: now, lastError: 'NO_TOKEN' },
    });
  }
  let sent = withoutToken.length;
  let failed = 0;
  let dead = 0;
  if (withToken.length === 0) return { sent, failed, dead };

  const fail = async (job: (typeof jobs)[number], error: string) => {
    if (job.attempts >= MAX_ATTEMPTS) {
      dead++;
      await prisma.pushJob.update({
        where: { id: job.id },
        data: { status: 'DEAD', lastError: error },
      });
      log.error('push: job DEAD', { id: job.id, kind: job.kind, error });
    } else {
      failed++;
      const delay = BACKOFF_MS[Math.min(job.attempts - 1, BACKOFF_MS.length - 1)]!;
      await prisma.pushJob.update({
        where: { id: job.id },
        data: { status: 'PENDING', lastError: error, scheduledAt: new Date(now.getTime() + delay) },
      });
    }
  };

  let tickets: ExpoTicket[];
  try {
    const res = await doFetch(EXPO_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      signal: AbortSignal.timeout(5_000),
      body: JSON.stringify(
        withToken.map((j) => ({
          to: tokenOf.get(j.userId),
          title: j.title,
          body: j.body,
          data: j.data,
          sound: 'default',
          priority: 'high',
        })),
      ),
    });
    if (!res.ok) throw new Error(`expo http ${res.status}`);
    tickets = ((await res.json()) as { data?: ExpoTicket[] }).data ?? [];
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    for (const j of withToken) await fail(j, message);
    return { sent, failed, dead };
  }

  for (const [i, job] of withToken.entries()) {
    const t = tickets[i];
    if (t?.status === 'ok') {
      sent++;
      await prisma.pushJob.update({
        where: { id: job.id },
        data: { status: 'SENT', sentAt: now, lastError: null },
      });
    } else if (t?.details?.error === 'DeviceNotRegistered') {
      sent++;
      await prisma.user.update({ where: { id: job.userId }, data: { pushToken: null } });
      await prisma.pushJob.update({
        where: { id: job.id },
        data: { status: 'SENT', sentAt: now, lastError: 'DeviceNotRegistered' },
      });
    } else {
      await fail(job, t?.details?.error ?? 'NO_TICKET');
    }
  }
  return { sent, failed, dead };
}

/**
 * Evening clock, run every 5 minutes: the ritual push at the couple's time,
 * then one reminder at 22:30 for whoever has not answered. Nothing after 23:30.
 */
export async function runRitualTick(
  deps: { now?: Date } = {},
): Promise<{ ritual: number; reminder: number }> {
  const now = deps.now ?? new Date();
  const couples = await prisma.couple.findMany({
    where: { members: { some: {} } },
    include: { members: { include: { user: { select: { id: true, firstName: true } } } } },
  });
  let ritual = 0;
  let reminder = 0;
  for (const c of couples) {
    if (c.members.length !== 2) continue;
    const t = localTime(now, c.timezone);
    if (t < c.ritualTime || t >= QUIET_FROM) continue;
    const day = coupleDay(now, c.timezone);
    await ensureQuestion(c.id, day);
    for (const m of c.members) {
      const before = await prisma.pushJob.count({
        where: { dedupeKey: `ritual:${c.id}:${day}:${m.userId}` },
      });
      if (before) continue;
      await enqueuePush(prisma, {
        userId: m.userId,
        kind: 'ritual',
        dedupeKey: `ritual:${c.id}:${day}:${m.userId}`,
      });
      ritual++;
    }
    if (t < REMINDER_AT) continue;
    const answered = new Set(
      (
        await prisma.answer.findMany({ where: { coupleId: c.id, day }, select: { userId: true } })
      ).map((a) => a.userId),
    );
    for (const m of c.members) {
      if (answered.has(m.userId)) continue;
      const key = `reminder:${c.id}:${day}:${m.userId}`;
      if (await prisma.pushJob.count({ where: { dedupeKey: key } })) continue;
      const other = c.members.find((x) => x.userId !== m.userId)!;
      await enqueuePush(
        prisma,
        answered.has(other.userId)
          ? { userId: m.userId, kind: 'reminder', dedupeKey: key, nome: other.user.firstName }
          : { userId: m.userId, kind: 'flame_risk', dedupeKey: key },
      );
      reminder++;
    }
  }
  return { ritual, reminder };
}

/**
 * Best-effort immediate send after a write (answer, mood, Ti penso), so the
 * partner is notified in seconds; the push-drain cron catches anything left.
 */
export async function sendPendingSoon(): Promise<void> {
  try {
    await drainPushJobs({ limit: 10 });
  } catch (err) {
    log.warn('push: immediate send failed, cron will retry', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
