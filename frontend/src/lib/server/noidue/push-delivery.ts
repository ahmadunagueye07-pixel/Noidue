// Envoi des notifications Noidue (service push d'Expo) et horloge du rituel.
import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { createLogger } from '@/lib/server/logger';
import { noteAlert } from './admin/alerts';
import { LATEST_RITUAL } from './couple';
import { coupleDay, instantAt, localTime } from './day';
import { later } from './later';
import { enqueuePush, ritualCopy } from './push';
import { PAUSE_AFTER, callsTonight, daysAway, inTheHabit, lastSigns } from './rhythm';
import { ensureQuestion } from './ritual';
import { effectiveRitualTime } from './ritual-time';

const log = createLogger();
const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_ATTEMPTS = 5;
const BACKOFF_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];
const STUCK_MS = 2 * 60_000;
const REMINDER_AT = '22:30';
const REMINDER_GAP_MIN = 60;
const QUIET_FROM = LATEST_RITUAL;
/** The morning weather push may leave within an hour of the chosen time. */
const MORNING_WINDOW_MIN = 60;
/** From this delay on, the owner is told that the evening question was late. */
const LATE_MS = 5 * 60_000;

export interface DrainDeps {
  fetch?: typeof fetch;
  now?: Date;
  limit?: number;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  details?: { error?: string };
}

interface ClaimedJob {
  id: string;
  userId: string;
  kind: string;
  title: string;
  body: string;
  data: Prisma.JsonValue;
  attempts: number;
  dedupeKey: string;
  dueAt: Date | null;
}

class ExpoHttpError extends Error {
  constructor(readonly status: number) {
    super(`expo http ${status}`);
  }
}

/** Why Expo took nothing, in one word of ours: its own text is never kept. */
function sendFailure(err: unknown): string {
  if (err instanceof ExpoHttpError) return `HTTP_${err.status}`;
  const name = err instanceof Error ? err.name : '';
  if (name === 'TimeoutError' || name === 'AbortError') return 'TIMEOUT';
  return name === 'SyntaxError' ? 'BAD_ANSWER' : 'NETWORK';
}

/** Why Expo refused one notification (« InvalidCredentials »). */
function refusal(ticket: ExpoTicket | undefined): string {
  const code = ticket?.details?.error;
  return typeof code === 'string' && /^[A-Za-z]{1,60}$/.test(code) ? code : 'NO_TICKET';
}

/**
 * Android channels created by the app (mobile/src/lib/push.ts). Without a
 * channelId, Expo falls back to a silent default channel (no heads-up).
 */
const COPPIA_KINDS = new Set([
  'partner_mood',
  'ti_penso',
  'project_step',
  'ritual_time',
  'partner_joined',
  'partner_left',
  'space_closed',
  'journey_step',
  'partner_reacted',
  'partner_photo',
  'photo_saved',
  'anniversary_tomorrow',
  'birthday_tomorrow',
  'date_tomorrow',
  'valentine_tomorrow',
  'game_turn',
  'game_ready',
  'sentence_turn',
  'sentence_ready',
]);

export function androidChannelFor(kind: string): 'rituale' | 'coppia' {
  return COPPIA_KINDS.has(kind) ? 'coppia' : 'rituale';
}

/**
 * The evening reminder: 22:30, but never sooner than an hour after the
 * couple's own ritual. A time past midnight ("24:15") never comes, and the
 * quiet hours (23:30) stop anything later anyway.
 */
export function reminderTimeFor(ritualTime: string): string {
  const at = addMinutes(ritualTime, REMINDER_GAP_MIN);
  return at > REMINDER_AT ? at : REMINDER_AT;
}

/** `HH:MM` plus minutes; past midnight it reads "24:15", a time that never comes. */
function addMinutes(hhmm: string, minutes: number): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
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

  // Claim atomically: each row goes to exactly one drain, even when two drains
  // (crons + inline sends) start in the same millisecond.
  const jobs = await prisma.$queryRaw<ClaimedJob[]>`
    UPDATE "PushJob"
    SET "status" = 'SENDING', "scheduledAt" = ${now}, "attempts" = "attempts" + 1
    WHERE "id" IN (
      SELECT "id" FROM "PushJob"
      WHERE "status" = 'PENDING' AND "scheduledAt" <= ${now}
      ORDER BY "scheduledAt" ASC
      LIMIT ${limit}::int
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "id", "userId", "kind", "title", "body", "data", "attempts", "dedupeKey", "dueAt"`;
  if (jobs.length === 0) return { sent: 0, failed: 0, dead: 0 };
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(jobs.map((j) => j.userId))] } },
    select: { id: true, pushToken: true, notificationsEnabled: true },
  });
  const tokenOf = new Map(users.map((u) => [u.id, u.pushToken]));
  // « Avvisi » off in Impostazioni: nothing leaves, and nothing waits to
  // leave later either.
  const muted = new Set(users.filter((u) => !u.notificationsEnabled).map((u) => u.id));
  const skipped = jobs.filter((j) => muted.has(j.userId));
  if (skipped.length) {
    await prisma.pushJob.updateMany({
      where: { id: { in: skipped.map((j) => j.id) } },
      data: { status: 'SKIPPED', lastError: 'DISABLED' },
    });
  }

  const live = jobs.filter((j) => !muted.has(j.userId));
  const withToken = live.filter((j) => tokenOf.get(j.userId));
  const withoutToken = live.filter((j) => !tokenOf.get(j.userId));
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
          channelId: androidChannelFor(j.kind),
        })),
      ),
    });
    if (!res.ok) throw new ExpoHttpError(res.status);
    tickets = ((await res.json()) as { data?: ExpoTicket[] }).data ?? [];
  } catch (err) {
    const code = sendFailure(err);
    for (const j of withToken) await fail(j, code);
    tellOwner({ refused: new Map([[code, withToken.length]]), dead, late: [], now });
    return { sent, failed, dead };
  }

  const refused = new Map<string, number>();
  const late: ClaimedJob[] = [];

  for (const [i, job] of withToken.entries()) {
    const t = tickets[i];
    if (t?.status === 'ok') {
      sent++;
      if (job.dueAt && now.getTime() - job.dueAt.getTime() > LATE_MS) late.push(job);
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
      const code = refusal(t);
      refused.set(code, (refused.get(code) ?? 0) + 1);
      await fail(job, code);
    }
  }
  tellOwner({ refused, dead, late, now });
  return { sent, failed, dead };
}

/** What went wrong on the way becomes an alert, once the answer has left. */
function tellOwner(o: {
  refused: Map<string, number>;
  dead: number;
  late: ClaimedJob[];
  now: Date;
}): void {
  const { refused, dead, late, now } = o;
  if (refused.size === 0 && dead === 0 && late.length === 0) return;
  later('push: alerts', async () => {
    for (const [code, times] of refused) await noteAlert('push', { code }, { times, now });
    if (dead > 0) await noteAlert('lost', {}, { times: dead, now });
    if (late.length === 0) return;
    const waited = Math.max(...late.map((j) => now.getTime() - j.dueAt!.getTime()));
    await noteAlert(
      'late',
      { minutes: Math.floor(waited / 60_000) },
      {
        // « ritual:<couple>:<day>:<person> » (ritualKey, below)
        coupleIds: [...new Set(late.map((j) => j.dedupeKey.split(':')[1]!))],
        times: late.length,
        now,
      },
    );
  });
}

/**
 * Evening clock, run every 5 minutes: the ritual push at the couple's time,
 * then one reminder at 22:30 for whoever has not answered. Nothing after 23:30.
 * Who has already answered is left alone, and a couple on a break hears less
 * and less (rhythm.ts).
 *
 * Scales with the evening, not the user base: couples are fetched per time
 * zone and only once their ritual time has passed, and the "already sent?"
 * checks are batched (a few queries per zone, not per couple).
 */
export async function runRitualTick(
  deps: { now?: Date } = {},
): Promise<{ ritual: number; reminder: number }> {
  const now = deps.now ?? new Date();
  const zones = await prisma.couple.findMany({
    distinct: ['timezone'],
    select: { timezone: true },
  });
  let ritual = 0;
  let reminder = 0;
  for (const { timezone } of zones) {
    const t = localTime(now, timezone);
    if (t >= QUIET_FROM) continue;
    const day = coupleDay(now, timezone);
    const couples = await prisma.couple.findMany({
      where: {
        timezone,
        closedAt: null,
        members: { some: {} },
        // The time of the day: the setting, or the previous time on the day
        // of a change that starts tomorrow (ritual-time.ts).
        OR: [{ ritualTime: { lte: t } }, { ritualTimeChangedDay: day, ritualTimePrev: { lte: t } }],
      },
      include: { members: { include: { user: { select: { id: true, firstName: true } } } } },
    });
    const pairs = couples.filter((c) => c.members.length === 2 && effectiveRitualTime(c, day) <= t);
    if (pairs.length === 0) continue;

    const ritualKey = (coupleId: string, userId: string) => `ritual:${coupleId}:${day}:${userId}`;
    const reminderKey = (coupleId: string, userId: string) =>
      `reminder:${coupleId}:${day}:${userId}`;
    const wanted = pairs.flatMap((c) =>
      c.members.flatMap((m) => [ritualKey(c.id, m.userId), reminderKey(c.id, m.userId)]),
    );
    const sent = new Set(
      (
        await prisma.pushJob.findMany({
          where: { dedupeKey: { in: wanted } },
          select: { dedupeKey: true },
        })
      ).map((j) => j.dedupeKey),
    );

    // Couples who may still have something to hear tonight.
    const open = pairs.filter((c) =>
      c.members.some(
        (m) =>
          !sent.has(ritualKey(c.id, m.userId)) ||
          (t >= REMINDER_AT && !sent.has(reminderKey(c.id, m.userId))),
      ),
    );
    if (open.length === 0) continue;
    const ids = open.map((c) => c.id);
    const [answers, signs] = await Promise.all([
      prisma.answer.findMany({
        where: { coupleId: { in: ids }, day },
        select: { coupleId: true, userId: true },
      }),
      lastSigns(ids, day),
    ]);
    const answered = new Set(answers.map((a) => `${a.coupleId}:${a.userId}`));
    const begun = new Set(answers.map((a) => a.coupleId));

    for (const c of open) {
      const other = (userId: string) => c.members.find((x) => x.userId !== userId)!;
      const away = (m: { userId: string; joinedAt: Date }) =>
        daysAway(signs.get(m.userId), coupleDay(m.joinedAt, timezone), day);

      // Once one of them has answered, the other has just been told
      // (« Tocca a te »): the evening call would only repeat it.
      const todo = c.members.filter(
        (m) => !begun.has(c.id) && !sent.has(ritualKey(c.id, m.userId)) && callsTonight(away(m)),
      );
      if (todo.length > 0) await ensureQuestion(c.id, day);
      // For a couple who met after its own time: the moment they were two.
      const dueAt = new Date(
        Math.max(
          instantAt(day, effectiveRitualTime(c, day), timezone).getTime(),
          ...c.members.map((m) => m.joinedAt.getTime()),
        ),
      );
      for (const m of todo) {
        const nome = other(m.userId).user.firstName;
        await enqueuePush(prisma, {
          userId: m.userId,
          kind: 'ritual',
          dedupeKey: ritualKey(c.id, m.userId),
          nome,
          copy: ritualCopy(day, nome),
          scheduledAt: now,
          dueAt,
        });
        ritual++;
      }

      if (t < REMINDER_AT || t < reminderTimeFor(effectiveRitualTime(c, day))) continue;
      const habit = inTheHabit(
        c.members.map((m) => signs.get(m.userId)),
        c.startedAt,
        day,
      );
      for (const m of c.members) {
        const key = reminderKey(c.id, m.userId);
        if (sent.has(key) || answered.has(`${c.id}:${m.userId}`)) continue;
        // Someone on a break has already had one notification tonight, at most.
        if (away(m) > PAUSE_AFTER) continue;
        const waiting = answered.has(`${c.id}:${other(m.userId).userId}`);
        if (!waiting && !habit) continue;
        await enqueuePush(
          prisma,
          waiting
            ? {
                userId: m.userId,
                kind: 'reminder',
                dedupeKey: key,
                nome: other(m.userId).user.firstName,
                scheduledAt: now,
              }
            : { userId: m.userId, kind: 'flame_risk', dedupeKey: key, scheduledAt: now },
        );
        reminder++;
      }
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

/**
 * Optional morning weather (cahier §15): at the time each partner chose, if
 * they have not picked today's weather yet. Once per day, never after the
 * window, never with « Avvisi » off.
 */
export async function runMorningTick(deps: { now?: Date } = {}): Promise<{ morning: number }> {
  const now = deps.now ?? new Date();
  const zones = await prisma.couple.findMany({
    distinct: ['timezone'],
    where: { closedAt: null },
    select: { timezone: true },
  });
  let morning = 0;
  for (const { timezone } of zones) {
    const t = localTime(now, timezone);
    const day = coupleDay(now, timezone);
    const members = await prisma.coupleMember.findMany({
      where: {
        couple: { timezone, closedAt: null },
        user: { notificationsEnabled: true, morningMoodTime: { not: null, lte: t } },
      },
      select: {
        userId: true,
        joinedAt: true,
        coupleId: true,
        user: { select: { morningMoodTime: true } },
        couple: {
          select: { members: { select: { userId: true, user: { select: { firstName: true } } } } },
        },
      },
    });
    const key = (userId: string) => `morning:${userId}:${day}`;
    const due = members.filter(
      (m) =>
        m.couple.members.length === 2 &&
        t < addMinutes(m.user.morningMoodTime ?? '99:99', MORNING_WINDOW_MIN),
    );
    if (due.length === 0) continue;
    const [signs, moods, sent] = await Promise.all([
      lastSigns([...new Set(due.map((m) => m.coupleId))], day),
      prisma.mood.findMany({
        where: { day, userId: { in: due.map((m) => m.userId) } },
        select: { userId: true },
      }),
      prisma.pushJob.findMany({
        where: { dedupeKey: { in: due.map((m) => key(m.userId)) } },
        select: { dedupeKey: true },
      }),
    ]);
    const skip = new Set([...moods.map((m) => key(m.userId)), ...sent.map((j) => j.dedupeKey)]);
    for (const m of due) {
      if (skip.has(key(m.userId))) continue;
      // Paused after a week without a sign; back with the first one.
      if (daysAway(signs.get(m.userId), coupleDay(m.joinedAt, timezone), day) > PAUSE_AFTER)
        continue;
      const partner = m.couple.members.find((x) => x.userId !== m.userId);
      morning += await enqueuePush(prisma, {
        userId: m.userId,
        kind: 'morning_mood',
        dedupeKey: key(m.userId),
        nome: partner?.user.firstName ?? null,
        scheduledAt: now,
      });
    }
  }
  return { morning };
}

/** Handled notifications are forgotten after 30 days: their text names the partner. */
export const PUSH_KEEP_MS = 30 * 24 * 60 * 60_000;

export async function purgeOldPushJobs(now = new Date()): Promise<number> {
  const r = await prisma.pushJob.deleteMany({
    where: {
      status: { in: ['SENT', 'SKIPPED', 'DEAD'] },
      scheduledAt: { lt: new Date(now.getTime() - PUSH_KEEP_MS) },
    },
  });
  return r.count;
}
