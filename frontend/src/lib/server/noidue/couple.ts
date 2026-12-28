// Espace couple : création, invitation, appariement, réglages, projets.
// Un utilisateur appartient au plus à un couple (CoupleMember.userId unique).
import 'server-only';
import { Prisma, type Couple } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { coupleDay, isCalendarDate, isValidTimeZone } from './day';
import { isConflict } from './db-errors';
import { displayInviteCode, makeInviteCode, normalizeInviteCode } from './invite-code';
import { nextCycleStart } from './cycle-math';
import { toCoupleDateDTO } from './couple-date-dto';
import { projectsInclude, toProjectDTO } from './project-dto';
import { enqueuePush } from './push';
import { planRitualTimeChange, ritualTimeFromTomorrow } from './ritual-time';
import type { CoupleState, ProjectType } from './types';

const INVITE_TTL_MS = 7 * 86_400_000;
/** A space closed by one partner is kept this long, then erased (account.ts). */
export const CLOSED_KEEP_MS = 30 * 86_400_000;
const CITY_MAX = 40;
/** The partner hears about a new ritual time once the changes settle. */
const RITUAL_TIME_PUSH_DELAY_MS = 60_000;
/** Must match QUIET_FROM in push-delivery.ts. */
export const LATEST_RITUAL = '23:30';
export const PROJECT_TYPES: readonly ProjectType[] = [
  'MATRIMONIO',
  'VIAGGIO',
  'CASA',
  'BEBE',
  'STUDI',
  'NUOVA_VITA',
  'ALTRO',
];

export type CoupleErrorCode =
  | 'NO_COUPLE'
  | 'COUPLE_INCOMPLETE'
  | 'COUPLE_COMPLETE'
  | 'INVITE_NOT_FOUND'
  | 'INVITE_EXPIRED'
  | 'COUPLE_FULL'
  | 'ALREADY_IN_COUPLE'
  | 'OWN_INVITE'
  | 'COUPLE_CLOSED'
  | 'NOT_FOUND'
  | 'TOO_MANY_DATES'
  | 'INVALID_INPUT';

export const COUPLE_ERROR_STATUS: Record<CoupleErrorCode, number> = {
  NO_COUPLE: 404,
  COUPLE_INCOMPLETE: 409,
  COUPLE_COMPLETE: 409,
  INVITE_NOT_FOUND: 404,
  INVITE_EXPIRED: 410,
  COUPLE_FULL: 409,
  ALREADY_IN_COUPLE: 409,
  OWN_INVITE: 400,
  COUPLE_CLOSED: 409,
  NOT_FOUND: 404,
  TOO_MANY_DATES: 409,
  INVALID_INPUT: 400,
};

export class CoupleError extends Error {
  constructor(public readonly code: CoupleErrorCode) {
    super(code);
  }
}

export interface CoupleContext {
  userId: string;
  partnerId: string;
  /** The caller opened the space, their partner joined it. */
  opener: boolean;
  couple: Couple;
}

const coupleInclude = {
  members: {
    include: {
      user: {
        select: {
          id: true,
          firstName: true,
          cycleLastStart: true,
          cycleLength: true,
          birthday: true,
        },
      },
    },
    orderBy: { joinedAt: 'asc' },
  },
  projects: projectsInclude,
  dates: { orderBy: [{ monthDay: 'asc' }, { createdAt: 'asc' }] },
} satisfies Prisma.CoupleInclude;
type CoupleWithMembers = Prisma.CoupleGetPayload<{ include: typeof coupleInclude }>;

function appUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

function toState(
  c: CoupleWithMembers,
  userId: string,
  now: Date,
  formerMemberName: string | null = null,
): CoupleState {
  const me = c.members.find((m) => m.userId === userId);
  const other = c.members.find((m) => m.userId !== userId);
  const today = coupleDay(now, c.timezone);
  const theirs = other?.user;
  return {
    id: c.id,
    status: c.members.length === 2 ? 'COMPLETE' : 'WAITING',
    inviteCode: c.inviteCode,
    inviteDisplay: displayInviteCode(c.inviteCode),
    inviteUrl: `${appUrl()}/invito/${c.inviteCode}`,
    inviteExpired: c.inviteExpiresAt.getTime() <= now.getTime(),
    me: {
      id: userId,
      firstName: me?.user.firstName ?? null,
      // Members come in joinedAt order: the first one opened the space.
      role: c.members[0]?.userId === userId ? 'CREATOR' : 'JOINER',
      cycleShared: !!me?.user.cycleLastStart,
      birthday: me?.user.birthday ?? null,
    },
    partner: other
      ? { id: other.userId, firstName: other.user.firstName, birthday: other.user.birthday }
      : null,
    // Only while they share it, and only the next start.
    partnerCycle:
      theirs?.cycleLastStart && theirs.cycleLength
        ? { nextStart: nextCycleStart(theirs.cycleLastStart, theirs.cycleLength, today) }
        : null,
    ritualTime: c.ritualTime,
    ritualTimeFromTomorrow: ritualTimeFromTomorrow(c, today),
    timezone: c.timezone,
    startedAt: c.startedAt,
    since: c.since,
    city: c.city,
    closed: c.closedAt ? { at: c.closedAt.toISOString(), formerMemberName } : null,
    projects: c.projects.map(toProjectDTO),
    dates: c.dates.map(toCoupleDateDTO),
  };
}

/** `toState`, plus the first name of whoever left a closed space. */
async function stateOf(c: CoupleWithMembers, userId: string, now: Date): Promise<CoupleState> {
  if (!c.closedAt || !c.formerMemberId) return toState(c, userId, now);
  const former = await prisma.user.findUnique({
    where: { id: c.formerMemberId },
    select: { firstName: true },
  });
  return toState(c, userId, now, former?.firstName ?? null);
}

async function findCoupleOf(userId: string): Promise<CoupleWithMembers | null> {
  const member = await prisma.coupleMember.findUnique({
    where: { userId },
    select: { coupleId: true },
  });
  if (!member) return null;
  return prisma.couple.findUnique({ where: { id: member.coupleId }, include: coupleInclude });
}

async function uniqueInviteCode(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
  for (let i = 0; i < 10; i++) {
    const code = makeInviteCode(user?.firstName ?? '');
    if (!(await prisma.couple.findUnique({ where: { inviteCode: code }, select: { id: true } })))
      return code;
  }
  throw new Error('could not allocate a unique invite code');
}

export async function getCoupleState(
  userId: string,
  now = new Date(),
): Promise<CoupleState | null> {
  const c = await findCoupleOf(userId);
  return c ? stateOf(c, userId, now) : null;
}

export async function createCouple(userId: string, now = new Date()): Promise<CoupleState> {
  const existing = await findCoupleOf(userId);
  if (existing) return stateOf(existing, userId, now);
  const inviteCode = await uniqueInviteCode(userId);
  // A new space, a new partner: a cycle shared with someone before stays off.
  await clearCycleShare(prisma, userId);
  try {
    const c = await prisma.couple.create({
      data: {
        inviteCode,
        inviteExpiresAt: new Date(now.getTime() + INVITE_TTL_MS),
        members: { create: { userId, joinedAt: now } },
      },
      include: coupleInclude,
    });
    return toState(c, userId, now);
  } catch (err) {
    // Double tap: the other request created it first.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const again = await findCoupleOf(userId);
      if (again) return stateOf(again, userId, now);
    }
    throw err;
  }
}

export async function regenerateInvite(userId: string, now = new Date()): Promise<CoupleState> {
  const c = await findCoupleOf(userId);
  if (!c) throw new CoupleError('NO_COUPLE');
  if (c.members.length === 2) throw new CoupleError('COUPLE_COMPLETE');
  const updated = await prisma.couple.update({
    where: { id: c.id },
    data: {
      inviteCode: await uniqueInviteCode(userId),
      // A closed space keeps its door open for the whole archive time.
      inviteExpiresAt: c.closedAt
        ? new Date(c.closedAt.getTime() + CLOSED_KEEP_MS)
        : new Date(now.getTime() + INVITE_TTL_MS),
    },
    include: coupleInclude,
  });
  return stateOf(updated, userId, now);
}

export async function joinCouple(
  userId: string,
  rawCode: string,
  now = new Date(),
): Promise<CoupleState> {
  const code = normalizeInviteCode(rawCode);
  const coupleId = await withSerializableRetry(() => joinTx(userId, code, now));
  const c = await prisma.couple.findUniqueOrThrow({
    where: { id: coupleId },
    include: coupleInclude,
  });
  return stateOf(c, userId, now);
}

/** The cycle is shared with one partner only: leaving or starting anew stops it. */
export async function clearCycleShare(
  db: Pick<Prisma.TransactionClient, 'user'>,
  userId: string,
): Promise<void> {
  await db.user.updateMany({
    where: { id: userId, cycleLastStart: { not: null } },
    data: { cycleLastStart: null, cycleLength: null },
  });
}

/**
 * Postgres aborts a serializable transaction that crosses another one: the
 * same code typed twice, but also unrelated couples joining at the same
 * moment; and one of two transactions that block each other. Try again after a
 * short random pause, longer each time, so that a crowd spreads out instead of
 * colliding again.
 */
export async function withSerializableRetry<T>(run: () => Promise<T>, attempts = 10): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await run();
    } catch (err) {
      if (!isConflict(err) || i >= attempts) throw err;
      await new Promise((r) => setTimeout(r, Math.random() * Math.min(20 * 2 ** i, 400)));
    }
  }
}

function joinTx(userId: string, code: string, now: Date): Promise<string> {
  return prisma.$transaction(
    async (tx) => {
      const target = await tx.couple.findUnique({
        where: { inviteCode: code },
        include: { members: { select: { userId: true } } },
      });
      if (!target) throw new CoupleError('INVITE_NOT_FOUND');
      if (target.members.some((m) => m.userId === userId)) throw new CoupleError('OWN_INVITE');
      if (target.members.length >= 2) throw new CoupleError('COUPLE_FULL');
      // A closed space only opens again for the partner who left it; anyone
      // else learns nothing more than « full ».
      const reopening = target.closedAt !== null;
      if (reopening && target.formerMemberId !== userId) throw new CoupleError('COUPLE_FULL');
      if (target.inviteExpiresAt.getTime() <= now.getTime())
        throw new CoupleError('INVITE_EXPIRED');

      const mine = await tx.coupleMember.findUnique({
        where: { userId },
        include: { couple: { include: { members: { select: { userId: true } } } } },
      });
      if (mine) {
        // A complete space, or a closed one still holding your history:
        // leave it first (Impostazioni), never silently.
        if (mine.couple.members.length >= 2 || mine.couple.closedAt)
          throw new CoupleError('ALREADY_IN_COUPLE');
        // Waiting space of the joiner: its life projects (typed during the
        // onboarding) move into the shared space before the shell is removed.
        // No file to delete: photos and videos need a complete space, and a
        // profile photo lives in the person's own folder (an upload still
        // open keeps its row: purgeExpiredUploads finds it).
        await tx.lifeProject.updateMany({
          where: { coupleId: mine.coupleId },
          data: { coupleId: target.id },
        });
        await tx.couple.delete({ where: { id: mine.coupleId } });
      }
      await tx.coupleMember.create({ data: { coupleId: target.id, userId, joinedAt: now } });
      // A shared cycle was agreed with one partner: it never follows into a
      // new space (coming back to the same one keeps nothing either: leaving
      // already cleared it).
      if (!reopening) await clearCycleShare(tx, userId);
      await tx.couple.update({
        where: { id: target.id },
        // Coming back: « ripartite da dove eravate », the first day stays.
        data: reopening
          ? { closedAt: null, formerMemberId: null }
          : { startedAt: coupleDay(now, target.timezone) },
      });
      // Whoever sent the invitation has been waiting for this.
      const waiting = target.members[0];
      const joiner = await tx.user.findUnique({
        where: { id: userId },
        select: { firstName: true },
      });
      if (waiting)
        await enqueuePush(tx, {
          userId: waiting.userId,
          kind: 'partner_joined',
          dedupeKey: `joined:${target.id}:${userId}:${now.getTime()}`,
          nome: joiner?.firstName ?? null,
          scheduledAt: now,
        });
      return target.id;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export interface InvitePreview {
  /** First name of whoever invites; null once the space is full. */
  inviter: string | null;
  status: 'OPEN' | 'EXPIRED' | 'FULL';
}

/**
 * What the invitation screen may show before signing in (public route):
 * the inviter's first name and whether the door is open. A full or closed
 * space says « full » and nothing else.
 */
export async function invitePreview(
  rawCode: string,
  now = new Date(),
): Promise<InvitePreview | null> {
  const code = normalizeInviteCode(rawCode);
  if (!/^[A-Z0-9]{6}$/.test(code)) return null;
  const c = await prisma.couple.findUnique({
    where: { inviteCode: code },
    select: {
      closedAt: true,
      inviteExpiresAt: true,
      members: { orderBy: { joinedAt: 'asc' }, select: { user: { select: { firstName: true } } } },
    },
  });
  if (!c) return null;
  if (c.members.length >= 2 || c.closedAt) return { inviter: null, status: 'FULL' };
  return {
    inviter: c.members[0]?.user.firstName ?? null,
    status: c.inviteExpiresAt.getTime() <= now.getTime() ? 'EXPIRED' : 'OPEN',
  };
}

/** Couple + partner of a user, for routes of the evening ritual. */
export async function loadCoupleContext(userId: string): Promise<CoupleContext> {
  const c = await findCoupleOf(userId);
  if (!c) throw new CoupleError('NO_COUPLE');
  if (c.closedAt) throw new CoupleError('COUPLE_CLOSED');
  const partner = c.members.find((m) => m.userId !== userId);
  if (!partner) throw new CoupleError('COUPLE_INCOMPLETE');
  const couple: Couple = {
    id: c.id,
    inviteCode: c.inviteCode,
    inviteExpiresAt: c.inviteExpiresAt,
    startedAt: c.startedAt,
    timezone: c.timezone,
    ritualTime: c.ritualTime,
    trialEndsAt: c.trialEndsAt,
    premiumUntil: c.premiumUntil,
    createdAt: c.createdAt,
    since: c.since,
    city: c.city,
    ritualTimePrev: c.ritualTimePrev,
    ritualTimeChangedDay: c.ritualTimeChangedDay,
    closedAt: c.closedAt,
    formerMemberId: c.formerMemberId,
  };
  return { userId, partnerId: partner.userId, opener: c.members[0]!.userId === userId, couple };
}

export interface SettingsInput {
  ritualTime?: string | undefined;
  timezone?: string | undefined;
  /** « Insieme da » : `YYYY-MM-DD`, not in the future; null clears it. */
  since?: string | null | undefined;
  city?: string | null | undefined;
}

export async function updateSettings(
  userId: string,
  input: SettingsInput,
  now = new Date(),
): Promise<CoupleState> {
  // After 23:30 the evening clock is quiet: no ritual push would ever leave.
  if (
    input.ritualTime !== undefined &&
    (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.ritualTime) || input.ritualTime >= LATEST_RITUAL)
  ) {
    throw new CoupleError('INVALID_INPUT');
  }
  if (input.timezone !== undefined && !isValidTimeZone(input.timezone))
    throw new CoupleError('INVALID_INPUT');
  const c = await findCoupleOf(userId);
  if (!c) throw new CoupleError('NO_COUPLE');

  const data: Prisma.CoupleUpdateInput = {};
  if (input.timezone !== undefined) data.timezone = input.timezone;
  if (input.since !== undefined) {
    const today = coupleDay(now, input.timezone ?? c.timezone);
    if (input.since !== null && (!isCalendarDate(input.since) || input.since > today))
      throw new CoupleError('INVALID_INPUT');
    data.since = input.since;
  }
  if (input.city !== undefined) {
    const city = input.city?.trim() ?? '';
    if (city.length > CITY_MAX) throw new CoupleError('INVALID_INPUT');
    data.city = city || null;
  }
  const partner = c.members.find((m) => m.userId !== userId);
  const me = c.members.find((m) => m.userId === userId);
  const change =
    input.ritualTime !== undefined && input.ritualTime !== c.ritualTime
      ? planRitualTimeChange(
          { ...c, timezone: input.timezone ?? c.timezone },
          input.ritualTime,
          now,
        )
      : null;
  if (change) {
    data.ritualTime = change.ritualTime;
    data.ritualTimePrev = change.ritualTimePrev;
    data.ritualTimeChangedDay = change.ritualTimeChangedDay;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.couple.update({ where: { id: c.id }, data, include: coupleInclude });
    if (change && partner) {
      // Several changes in a row: only the last one is announced.
      await tx.pushJob.deleteMany({
        where: { userId: partner.userId, kind: 'ritual_time', status: 'PENDING' },
      });
      await enqueuePush(tx, {
        userId: partner.userId,
        kind: 'ritual_time',
        dedupeKey: `ritual_time:${c.id}:${now.getTime()}`,
        nome: me?.user.firstName ?? null,
        vars: { quando: change.fromTomorrow ? 'Da domani' : 'Da stasera', ora: change.ritualTime },
        scheduledAt: new Date(now.getTime() + RITUAL_TIME_PUSH_DELAY_MS),
      });
    }
    return u;
  });
  return stateOf(updated, userId, now);
}
