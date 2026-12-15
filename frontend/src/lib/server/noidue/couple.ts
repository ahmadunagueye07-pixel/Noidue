// Espace couple : création, invitation, appariement, réglages, projets.
// Un utilisateur appartient au plus à un couple (CoupleMember.userId unique).
import 'server-only';
import { Prisma, type Couple } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { coupleDay, isValidTimeZone } from './day';
import { displayInviteCode, makeInviteCode, normalizeInviteCode } from './invite-code';
import type { CoupleState, LifeProjectDTO, ProjectType } from './types';

const INVITE_TTL_MS = 7 * 86_400_000;
/** Must match QUIET_FROM in push-delivery.ts. */
export const LATEST_RITUAL = '23:30';
const PROJECT_TYPES: readonly ProjectType[] = [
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
  couple: Couple;
}

const coupleInclude = {
  members: {
    include: { user: { select: { id: true, firstName: true } } },
    orderBy: { joinedAt: 'asc' },
  },
  projects: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.CoupleInclude;
type CoupleWithMembers = Prisma.CoupleGetPayload<{ include: typeof coupleInclude }>;

function appUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

function toState(c: CoupleWithMembers, userId: string, now: Date): CoupleState {
  const me = c.members.find((m) => m.userId === userId);
  const other = c.members.find((m) => m.userId !== userId);
  return {
    id: c.id,
    status: c.members.length === 2 ? 'COMPLETE' : 'WAITING',
    inviteCode: c.inviteCode,
    inviteDisplay: displayInviteCode(c.inviteCode),
    inviteUrl: `${appUrl()}/invito/${c.inviteCode}`,
    inviteExpired: c.inviteExpiresAt.getTime() <= now.getTime(),
    me: { id: userId, firstName: me?.user.firstName ?? null },
    partner: other ? { id: other.userId, firstName: other.user.firstName } : null,
    ritualTime: c.ritualTime,
    timezone: c.timezone,
    startedAt: c.startedAt,
    projects: c.projects.map(
      (p): LifeProjectDTO => ({
        id: p.id,
        type: p.type as ProjectType,
        title: p.title,
        targetLabel: p.targetLabel,
        firstStep: p.firstStep,
      }),
    ),
  };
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
  return c ? toState(c, userId, now) : null;
}

export async function createCouple(userId: string, now = new Date()): Promise<CoupleState> {
  const existing = await findCoupleOf(userId);
  if (existing) return toState(existing, userId, now);
  const inviteCode = await uniqueInviteCode(userId);
  try {
    const c = await prisma.couple.create({
      data: {
        inviteCode,
        inviteExpiresAt: new Date(now.getTime() + INVITE_TTL_MS),
        members: { create: { userId } },
      },
      include: coupleInclude,
    });
    return toState(c, userId, now);
  } catch (err) {
    // Double tap: the other request created it first.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const again = await findCoupleOf(userId);
      if (again) return toState(again, userId, now);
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
      inviteExpiresAt: new Date(now.getTime() + INVITE_TTL_MS),
    },
    include: coupleInclude,
  });
  return toState(updated, userId, now);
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
  return toState(c, userId, now);
}

/** Two partners typing the same code at once: Postgres aborts one tx (P2034); retry it. */
async function withSerializableRetry<T>(run: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await run();
    } catch (err) {
      const conflict = err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034';
      if (!conflict || i >= attempts) throw err;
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
      if (target.inviteExpiresAt.getTime() <= now.getTime())
        throw new CoupleError('INVITE_EXPIRED');

      const mine = await tx.coupleMember.findUnique({
        where: { userId },
        include: { couple: { include: { members: { select: { userId: true } } } } },
      });
      if (mine) {
        if (mine.couple.members.length >= 2) throw new CoupleError('ALREADY_IN_COUPLE');
        // Waiting space of the joiner: its life projects (typed during the
        // onboarding) move into the shared space before the shell is removed.
        await tx.lifeProject.updateMany({
          where: { coupleId: mine.coupleId },
          data: { coupleId: target.id },
        });
        await tx.couple.delete({ where: { id: mine.coupleId } });
      }
      await tx.coupleMember.create({ data: { coupleId: target.id, userId } });
      await tx.couple.update({
        where: { id: target.id },
        data: { startedAt: coupleDay(now, target.timezone) },
      });
      return target.id;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/** Couple + partner of a user, for routes of the evening ritual. */
export async function loadCoupleContext(userId: string): Promise<CoupleContext> {
  const c = await findCoupleOf(userId);
  if (!c) throw new CoupleError('NO_COUPLE');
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
  return { userId, partnerId: partner.userId, couple };
}

export async function updateSettings(
  userId: string,
  input: { ritualTime?: string; timezone?: string },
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
  const data: { ritualTime?: string; timezone?: string } = {};
  if (input.ritualTime !== undefined) data.ritualTime = input.ritualTime;
  if (input.timezone !== undefined) data.timezone = input.timezone;
  const updated = await prisma.couple.update({ where: { id: c.id }, data, include: coupleInclude });
  return toState(updated, userId, now);
}

export interface ProjectInput {
  type: string;
  title: string;
  targetLabel?: string | undefined;
  firstStep?: string | undefined;
}

export async function replaceProjects(
  userId: string,
  projects: ProjectInput[],
  now = new Date(),
): Promise<CoupleState> {
  if (projects.length > 7) throw new CoupleError('INVALID_INPUT');
  for (const p of projects) {
    if (!(PROJECT_TYPES as readonly string[]).includes(p.type))
      throw new CoupleError('INVALID_INPUT');
    if (!p.title.trim() || p.title.length > 60) throw new CoupleError('INVALID_INPUT');
  }
  const c = await findCoupleOf(userId);
  if (!c) throw new CoupleError('NO_COUPLE');
  await prisma.$transaction([
    prisma.lifeProject.deleteMany({ where: { coupleId: c.id } }),
    prisma.lifeProject.createMany({
      data: projects.map((p) => ({
        coupleId: c.id,
        type: p.type,
        title: p.title.trim(),
        targetLabel: p.targetLabel?.trim() || null,
        firstStep: p.firstStep?.trim() || null,
      })),
    }),
  ]);
  return toState(
    await prisma.couple.findUniqueOrThrow({ where: { id: c.id }, include: coupleInclude }),
    userId,
    now,
  );
}
