// Vie du compte et de l'espace de couple (Impostazioni) : quitter l'espace,
// supprimer son compte, exporter ses données, purge des espaces fermés.
//
// Quitter ferme l'espace pour les deux : celui qui part est détaché, l'espace
// reste archivé 30 jours et ne se rouvre que pour lui (même lien). Supprimer
// son compte efface le compte et les données du couple, tout de suite.
import 'server-only';
import { Prisma, type User } from '@prisma/client';
import { createLogger } from '@/lib/server/logger';
import { prisma } from '@/lib/server/prisma';
import { isAdminEmail } from './admin/entry';
import { revokeAppleToken } from './apple-revoke';
import { getQuestion } from './content';
import { CLOSED_KEEP_MS, clearCycleShare, CoupleError, withSerializableRetry } from './couple';
import { exportGarden } from './garden';
import { exportMemories } from './memories';
import { exportPartite } from './partite';
import { exportProfilePhoto } from './profile-photo';
import { projectsInclude, toProjectDTO } from './project-dto';
import { toCoupleDateDTO } from './couple-date-dto';
import { enqueuePush } from './push';
import { isJourneyTheme, journeyTitle } from './journey-content';
import { isReactionKind } from './ritual';
import { exportSentences } from './sentence';
import { userPrefix } from './storage';
import { enqueueCouplePurge, enqueuePurge } from './storage-purge';
import type { NoidueExport } from './types';

const log = createLogger();

/**
 * « Esci dallo spazio di coppia ». Alone in the space (waiting, or the one
 * left behind in a closed space): the space and its history are erased —
 * that is « start over ». With a partner: the space closes and waits 30 days.
 */
export async function leaveCouple(userId: string, now = new Date()): Promise<void> {
  // Serializable, as joining: both partners leaving at once must end with the
  // space erased (the second one finds themselves alone), never half closed.
  await withSerializableRetry(() => leaveTx(userId, now));
}

/**
 * My space, and those I had left: locked before anything in them is read or
 * written, always the space first. My partner may be leaving, or erasing their
 * account, at this very moment: one of the two waits, neither blocks the other.
 */
async function lockSpaces(tx: Prisma.TransactionClient, userId: string): Promise<string[]> {
  const spaces = await tx.$queryRaw<{ id: string }[]>`
    SELECT c."id" FROM "Couple" c
    WHERE c."formerMemberId" = ${userId}
       OR c."id" IN (SELECT m."coupleId" FROM "CoupleMember" m WHERE m."userId" = ${userId})
    ORDER BY c."id" FOR UPDATE OF c`;
  return spaces.map((c) => c.id);
}

function leaveTx(userId: string, now: Date): Promise<void> {
  return prisma.$transaction(
    async (tx) => {
      await lockSpaces(tx, userId);
      const mine = await tx.coupleMember.findUnique({
        where: { userId },
        select: {
          coupleId: true,
          user: { select: { firstName: true } },
          couple: { select: { members: { select: { userId: true } } } },
        },
      });
      if (!mine) throw new CoupleError('NO_COUPLE');
      // What was shared with this partner stops with the space.
      await clearCycleShare(tx, userId);
      const partner = mine.couple.members.find((m) => m.userId !== userId);
      if (!partner) {
        await tx.couple.delete({ where: { id: mine.coupleId } });
        // Its photos and videos follow (StoragePurge, drained after the response).
        await enqueueCouplePurge(tx, mine.coupleId);
        // The partner left a moment ago: that news is moot now.
        await tx.pushJob.deleteMany({
          where: { userId, kind: 'partner_left', status: 'PENDING' },
        });
        return;
      }
      await tx.coupleMember.delete({ where: { userId } });
      await tx.couple.update({
        where: { id: mine.coupleId },
        data: {
          closedAt: now,
          formerMemberId: userId,
          inviteExpiresAt: new Date(now.getTime() + CLOSED_KEEP_MS),
        },
      });
      await enqueuePush(tx, {
        userId: partner.userId,
        kind: 'partner_left',
        dedupeKey: `left:${mine.coupleId}:${now.getTime()}`,
        nome: mine.user.firstName,
        scheduledAt: now,
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Spaces closed more than 30 days ago, with everything in them — their files
 * too. DELETE … RETURNING: only the spaces really erased lose their files (a
 * space reopened a moment before keeps them).
 */
export async function purgeClosedCouples(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - CLOSED_KEEP_MS);
  return prisma.$transaction(async (tx) => {
    const gone = await tx.$queryRaw<{ id: string }[]>`
      DELETE FROM "Couple" WHERE "closedAt" < ${cutoff} RETURNING "id"`;
    for (const { id } of gone) await enqueueCouplePurge(tx, id);
    return gone.length;
  });
}

/** Who the row is for, and since when: all that may outlive a person in it. */
type Outlives =
  | 'id'
  | 'email'
  | 'emailVerifiedAt'
  | 'tokenVersion'
  | 'role'
  | 'status'
  | 'createdAt'
  | 'updatedAt';

/** The rest, as before the person came. A new column has to choose its side. */
const FORGOTTEN: Omit<User, Outlives> = {
  passwordHash: null,
  withdrawalPinHash: null,
  name: null,
  avatarUrl: null,
  firstName: null,
  pushToken: null,
  lockEnabled: true,
  notificationsEnabled: true,
  morningMoodTime: null,
  cycleLastStart: null,
  cycleLength: null,
  appleRefreshToken: null,
  photoId: null,
  birthday: null,
};

/** Where the row must stay: the person leaves it, and is signed out everywhere. */
const emptied = (userId: string, data: Prisma.UserUpdateInput = {}) => [
  prisma.oAuthAccount.deleteMany({ where: { userId } }),
  prisma.verificationCode.deleteMany({ where: { userId } }),
  prisma.notification.deleteMany({ where: { userId } }),
  prisma.notificationPreferences.deleteMany({ where: { userId } }),
  prisma.clientWrite.deleteMany({ where: { userId } }),
  prisma.adminSession.deleteMany({ where: { userId } }),
  prisma.user.update({
    where: { id: userId },
    data: { ...FORGOTTEN, tokenVersion: { increment: 1 }, ...data },
  }),
];

/**
 * « Elimina il mio account »: the user, their space (answers, weather,
 * projects), any space they had left and their profile photo. The partner is
 * told, the Sign in with Apple token revoked. Running it twice is harmless.
 */
export async function deleteAccount(userId: string, now = new Date()): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      firstName: true,
      appleRefreshToken: true,
      adminProfile: { select: { totpSecret: true } },
    },
  });
  if (!user) return;
  if (user.appleRefreshToken && !(await revokeAppleToken(user.appleRefreshToken)))
    log.warn('account: Apple token not revoked', { userId });

  await withSerializableRetry(() =>
    prisma.$transaction(async (tx) => {
      // Both partners at once: the second finds no space here any more.
      const ids = await lockSpaces(tx, userId);
      // My partner, or whoever still waits in a space I had left, is told.
      const others = await tx.coupleMember.findMany({
        where: { coupleId: { in: ids }, userId: { not: userId } },
        select: { coupleId: true, userId: true },
      });
      for (const other of others)
        await enqueuePush(tx, {
          userId: other.userId,
          kind: 'space_closed',
          dedupeKey: `closed:${other.coupleId}`,
          nome: user.firstName,
          scheduledAt: now,
        });
      await tx.couple.deleteMany({ where: { id: { in: ids } } });
      for (const id of ids) await enqueueCouplePurge(tx, id);
      // My profile photo, and whatever else is in my own folder.
      await enqueuePurge(tx, userPrefix(userId));
      await tx.pushJob.deleteMany({ where: { userId } });
    }),
  );

  // The administration asks for two things: this address, then a key. Erased
  // with the account, the key would be chosen again by whoever has the address.
  if (user.adminProfile?.totpSecret && isAdminEmail(user.email)) {
    await prisma.$transaction(emptied(userId));
    return;
  }

  try {
    await prisma.user.delete({ where: { id: userId } });
  } catch (err) {
    if (!(err instanceof Prisma.PrismaClientKnownRequestError)) throw err;
    if (err.code === 'P2025') return; // deleted meanwhile
    if (err.code !== 'P2003') throw err;
    // Staff accounts keep their audit trail (AdminAction, owned
    // organisations, withdrawals): the person is removed, the row stays.
    await prisma.$transaction([
      // The way into the administration goes with the person.
      prisma.adminDevice.deleteMany({ where: { userId } }),
      prisma.adminProfile.deleteMany({ where: { userId } }),
      ...emptied(userId, { email: `deleted+${userId}@noidue.invalid`, status: 'SUSPENDED' }),
    ]);
  }
}

/**
 * « Scarica i vostri ricordi »: everything the user can already see in the
 * app, nothing more. GOLDEN RULE: the partner's answer of a day only travels
 * with mine.
 */
export async function exportData(userId: string, now = new Date()): Promise<NoidueExport> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { firstName: true, email: true, photoId: true, birthday: true },
  });
  if (!user) throw new CoupleError('NOT_FOUND');
  const photo = await exportProfilePhoto(userId, user.photoId);
  const me: NoidueExport['me'] = {
    firstName: user.firstName,
    email: user.email,
    ...(user.birthday ? { birthday: user.birthday } : {}),
    ...(photo ? { photo } : {}),
  };
  const member = await prisma.coupleMember.findUnique({
    where: { userId },
    select: { coupleId: true },
  });
  // Someone who left a space can still take their own history with them.
  const coupleId =
    member?.coupleId ??
    (
      await prisma.couple.findFirst({
        where: { formerMemberId: userId },
        orderBy: { closedAt: 'desc' },
        select: { id: true },
      })
    )?.id;
  const empty: NoidueExport = {
    version: 1,
    exportedAt: now.toISOString(),
    me,
    couple: null,
    days: [],
    moods: [],
    projects: [],
  };
  if (!coupleId) return empty;

  const c = await prisma.couple.findUniqueOrThrow({
    where: { id: coupleId },
    include: {
      members: { include: { user: { select: { firstName: true } } } },
      projects: projectsInclude,
      dates: { orderBy: [{ monthDay: 'asc' }, { createdAt: 'asc' }] },
      questions: { orderBy: { day: 'asc' } },
      answers: { orderBy: { day: 'asc' } },
      moods: { orderBy: { day: 'asc' } },
      journeys: { orderBy: { startDay: 'asc' } },
      reactions: true,
      halves: { orderBy: { week: 'asc' } },
    },
  });
  const other = c.members.find((m) => m.userId !== userId);
  const otherId = other?.userId ?? (c.formerMemberId !== userId ? c.formerMemberId : null);
  const partnerName =
    other?.user.firstName ??
    (otherId
      ? ((await prisma.user.findUnique({ where: { id: otherId }, select: { firstName: true } }))
          ?.firstName ?? null)
      : null);

  const days = new Map<string, NoidueExport['days'][number]>();
  for (const q of c.questions) {
    const found = getQuestion(q.questionId);
    days.set(q.day, {
      day: q.day,
      question: found ? { tema: found.tema, testo: found.testo } : null,
      mine: null,
    });
  }
  const mineByDay = new Map(c.answers.filter((a) => a.userId === userId).map((a) => [a.day, a]));
  for (const a of mineByDay.values()) {
    const d = days.get(a.day) ?? { day: a.day, question: null, mine: null };
    d.mine = a.text;
    days.set(a.day, d);
  }
  for (const a of c.answers) {
    if (a.userId === userId || !mineByDay.has(a.day)) continue;
    const d = days.get(a.day)!;
    d.partner = a.text;
    const kindOf = (id: string) => {
      const k = c.reactions.find((r) => r.day === a.day && r.userId === id)?.kind;
      return isReactionKind(k) ? k : null;
    };
    d.reactions = { mine: kindOf(userId), partner: kindOf(a.userId) };
  }

  const moods = new Map<string, NoidueExport['moods'][number]>();
  for (const m of c.moods) {
    const row = moods.get(m.day) ?? { day: m.day, mine: null, partner: null };
    if (m.userId === userId) row.mine = m.value;
    else row.partner = m.value;
    moods.set(m.day, row);
  }

  return {
    ...empty,
    couple: {
      partner: partnerName,
      since: c.since,
      city: c.city,
      startedAt: c.startedAt,
      ritualTime: c.ritualTime,
    },
    days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)),
    journeys: c.journeys.map((j) => ({
      title: journeyTitle(isJourneyTheme(j.theme) ? j.theme : 'COMUNICAZIONE'),
      startDay: j.startDay,
      evenings: new Set(j.doneDays).size,
      phrase: j.phrase,
    })),
    moods: [...moods.values()],
    projects: c.projects.map(toProjectDTO),
    sentences: exportSentences(c.halves, userId),
    dates: c.dates.map(toCoupleDateDTO),
    // Photos and videos as links valid 7 days; my secret garden, mine only.
    memories: await exportMemories(c.id, userId, c.timezone, now),
    garden: await exportGarden(c.id, userId),
    games: await exportPartite(c, userId, otherId ? { id: otherId, firstName: partnerName } : null),
  };
}
