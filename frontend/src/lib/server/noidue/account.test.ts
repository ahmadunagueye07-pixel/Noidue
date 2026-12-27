import { PrismaClient, type User } from '@prisma/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { OWNER, signedInOwner } from '@/test-utils/noidue-console';
import { admit, proposedSecret, readSession } from './admin/session';
import { createCouple, getCoupleState, joinCouple } from './couple';
import { deleteAccount, exportData, leaveCouple, purgeClosedCouples } from './account';
import { shareCycle } from './cycle';
import { signInMobile } from './mobile-auth';
import { addProject, addStep } from './projects';
import { buildToday, sealAnswer } from './ritual';

const { revokeAppleToken } = vi.hoisted(() => ({
  revokeAppleToken: vi.fn(async (_stored: string) => true),
}));
vi.mock('./apple-revoke', () => ({ revokeAppleToken }));

const rome = (hhmm: string, day = '2026-12-15') => new Date(`${day}T${hhmm}:00+01:00`);
const uuid = () => crypto.randomUUID();

async function paired(
  names: [string, string] = ['Giulia', 'Marco'],
): Promise<{ g: string; m: string; code: string }> {
  const [g, m] = [await makeUser(names[0]), await makeUser(names[1])];
  const c = await createCouple(g, rome('10:00'));
  await joinCouple(m, c.inviteCode, rome('10:00'));
  return { g, m, code: c.inviteCode };
}

async function answer(userId: string, text: string, day = '2026-12-15'): Promise<void> {
  await buildToday(userId, rome('20:40', day));
  await sealAnswer(userId, { day, text, clientId: uuid() }, rome('20:41', day));
}

describeDb('export', () => {
  it('GOLDEN RULE: a partner answer of a day I did not answer stays out of my file', async () => {
    const { g, m } = await paired();
    await answer(m, 'SEGRETO-MARCO');
    await answer(g, 'Mia del 16', '2026-12-16');
    await answer(m, 'Sua del 16', '2026-12-16');
    const e = await exportData(g, rome('21:00', '2026-12-16'));
    expect(JSON.stringify(e)).not.toContain('SEGRETO-MARCO');
    const d15 = e.days.find((d) => d.day === '2026-12-15');
    expect(d15).toMatchObject({ mine: null });
    expect(d15).not.toHaveProperty('partner');
    expect(e.days.find((d) => d.day === '2026-12-16')).toMatchObject({
      mine: 'Mia del 16',
      partner: 'Sua del 16',
    });
    expect(e).toMatchObject({
      version: 1,
      me: { firstName: 'Giulia', email: 'giulia@noidue.test' },
      couple: { partner: 'Marco', startedAt: '2026-12-15' },
    });
    expect(e.days.find((d) => d.day === '2026-12-16')?.question?.testo).toEqual(expect.any(String));
  });

  it('carries the projects and the weather of both', async () => {
    const { g, m } = await paired();
    const p = await addProject(g, { type: 'ALTRO', title: 'Orto' });
    await addStep(g, p.id, { title: 'Comprare i semi', ownerId: m });
    await testDb.mood.create({
      data: {
        coupleId: (await testDb.coupleMember.findUniqueOrThrow({ where: { userId: g } })).coupleId,
        userId: m,
        day: '2026-12-15',
        value: 'STANCO',
        clientId: 'm1',
      },
    });
    const e = await exportData(g, rome('21:00'));
    expect(e.projects[0]).toMatchObject({ title: 'Orto', steps: [{ title: 'Comprare i semi' }] });
    expect(e.moods).toEqual([{ day: '2026-12-15', mine: null, partner: 'STANCO' }]);
  });
});

describeDb('leaving the couple space', () => {
  it('closes it for both: Giulia sees it closed, a stranger cannot use the code, Marco can come back', async () => {
    const { g, m, code } = await paired();
    await answer(g, 'Prima di partire');
    await leaveCouple(m, rome('21:00'));

    expect(await getCoupleState(m, rome('21:01'))).toBeNull();
    const seen = await getCoupleState(g, rome('21:01'));
    expect(seen).toMatchObject({ status: 'WAITING', partner: null });
    expect(seen?.closed).toMatchObject({ formerMemberName: 'Marco' });
    await expect(buildToday(g, rome('21:02'))).rejects.toMatchObject({ code: 'COUPLE_CLOSED' });
    await expect(addProject(g, { type: 'CASA', title: 'Casa' })).rejects.toMatchObject({
      code: 'COUPLE_CLOSED',
    });
    const push = await testDb.pushJob.findFirstOrThrow({ where: { kind: 'partner_left' } });
    expect(push).toMatchObject({ userId: g, title: 'Marco ha lasciato lo spazio di coppia' });

    const sara = await makeUser('Sara');
    await expect(joinCouple(sara, code, rome('21:05'))).rejects.toMatchObject({
      code: 'COUPLE_FULL',
    });

    // Ten days later Marco comes back through the same link: everything resumes.
    const back = await joinCouple(m, code, rome('10:00', '2026-12-25'));
    expect(back).toMatchObject({ status: 'COMPLETE', closed: null, startedAt: '2026-12-15' });
    expect(await testDb.answer.count()).toBe(1);
  });

  it('after 30 days a closed space is erased', async () => {
    const { g, m } = await paired();
    await answer(g, 'Archiviata');
    await leaveCouple(m, rome('21:00'));
    expect(await purgeClosedCouples(rome('21:00', '2027-01-13'))).toBe(0);
    expect(await purgeClosedCouples(rome('21:01', '2027-01-15'))).toBe(1);
    expect(await testDb.answer.count()).toBe(0);
    expect(await getCoupleState(g, rome('21:02', '2027-01-15'))).toBeNull();
  });

  it('the one left behind can start over: the old space is erased', async () => {
    const { g, m } = await paired();
    await answer(g, 'Da cancellare');
    await leaveCouple(m, rome('21:00'));
    await leaveCouple(g, rome('21:10'));
    expect(await getCoupleState(g, rome('21:11'))).toBeNull();
    expect(await testDb.couple.count()).toBe(0);
    expect(await testDb.answer.count()).toBe(0);
    const fresh = await createCouple(g, rome('21:12'));
    expect(fresh.closed).toBeNull();
  });

  it('a waiting space is simply removed when its only member leaves', async () => {
    const g = await makeUser('Giulia');
    await createCouple(g, rome('10:00'));
    await leaveCouple(g, rome('10:01'));
    expect(await testDb.couple.count()).toBe(0);
    expect(await testDb.pushJob.count()).toBe(0);
  });

  it('a closed space is not left behind by joining another one: start over first', async () => {
    const { g, m } = await paired();
    await leaveCouple(m, rome('21:00'));
    const sara = await makeUser('Sara');
    const other = await createCouple(sara, rome('21:00'));
    await expect(joinCouple(g, other.inviteCode, rome('21:05'))).rejects.toMatchObject({
      code: 'ALREADY_IN_COUPLE',
    });
  });

  it('both leaving at the same moment erase the space, nothing stays half closed', async () => {
    const { g, m } = await paired();
    await answer(g, 'Insieme fino a qui');
    await Promise.all([leaveCouple(g, rome('21:00')), leaveCouple(m, rome('21:00'))]);
    expect(await testDb.couple.count()).toBe(0);
    expect(await testDb.answer.count()).toBe(0);
    expect(await testDb.coupleMember.count()).toBe(0);
    // Nobody is told « X left » after leaving themselves.
    expect(await testDb.pushJob.count({ where: { kind: 'partner_left' } })).toBe(0);
  });

  it('leaving while my partner erases their account: neither blocks the other', async () => {
    const { g } = await paired();
    const { coupleId } = await testDb.coupleMember.findUniqueOrThrow({ where: { userId: g } });
    const other = new PrismaClient({
      datasources: { db: { url: process.env.NOIDUE_TEST_DATABASE_URL! } },
    });
    let release!: () => void;
    const hold = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    const theirs = other.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Couple" WHERE "id" = ${coupleId} FOR UPDATE`;
        locked();
        await hold;
        await tx.couple.delete({ where: { id: coupleId } });
      },
      { timeout: 15_000 },
    );
    try {
      await isLocked;
      const mine = leaveCouple(g, rome('21:00')).then(
        () => 'left',
        (e: { code?: string }) => e.code ?? 'error',
      );
      await new Promise((r) => setTimeout(r, 400));
      release();
      await theirs;
      // Nothing left to leave: the space went with their account.
      expect(await mine).toBe('NO_COUPLE');
      expect(await testDb.couple.count()).toBe(0);
    } finally {
      release();
      await other.$disconnect();
    }
  });

  it('a shared cycle is never carried to the next partner', async () => {
    const { g, m } = await paired();
    await shareCycle(m, { lastStart: '2026-12-01', length: 28 }, rome('11:00'));
    await leaveCouple(m, rome('21:00'));
    expect(
      await testDb.user.findUniqueOrThrow({
        where: { id: m },
        select: { cycleLastStart: true, cycleLength: true },
      }),
    ).toEqual({ cycleLastStart: null, cycleLength: null });

    // Even a share left over from an erased space does not follow into a new one.
    await shareCycle(g, { lastStart: '2026-12-01', length: 28 }, rome('21:05'));
    await deleteAccount(m, rome('21:06'));
    const sara = await makeUser('Sara');
    const fresh = await createCouple(sara, rome('21:10'));
    await joinCouple(g, fresh.inviteCode, rome('21:11'));
    expect((await getCoupleState(sara, rome('21:12')))?.partnerCycle).toBeNull();
    expect((await getCoupleState(g, rome('21:12')))?.me.cycleShared).toBe(false);

    const luca = await makeUser('Luca');
    await shareCycle(sara, { lastStart: '2026-12-01', length: 28 }, rome('21:13'));
    await leaveCouple(g, rome('21:14'));
    await leaveCouple(sara, rome('21:15'));
    const again = await createCouple(sara, rome('21:16'));
    await joinCouple(luca, again.inviteCode, rome('21:17'));
    expect((await getCoupleState(luca, rome('21:18')))?.partnerCycle).toBeNull();
  });

  it('coming back keeps what the one who stayed still shares', async () => {
    const { g, m, code } = await paired();
    await shareCycle(g, { lastStart: '2026-12-01', length: 28 }, rome('11:00'));
    await leaveCouple(m, rome('21:00'));
    await joinCouple(m, code, rome('10:00', '2026-12-20'));
    expect((await getCoupleState(m, rome('10:01', '2026-12-20')))?.partnerCycle).toEqual({
      nextStart: '2026-12-29',
    });
  });

  it('leaving without a couple is NO_COUPLE', async () => {
    const g = await makeUser('Giulia');
    await expect(leaveCouple(g, rome('10:00'))).rejects.toMatchObject({ code: 'NO_COUPLE' });
  });
});

describeDb('deleting the account', () => {
  it('erases the user and the couple; Marco is told; a second delete does nothing', async () => {
    const { g, m } = await paired();
    await addProject(g, { type: 'CASA', title: 'Casa' });
    await answer(g, 'Da cancellare');
    await testDb.pushJob.create({
      data: { userId: g, kind: 'ritual', title: 't', body: 'b', dedupeKey: 'old' },
    });
    await testDb.user.update({ where: { id: g }, data: { appleRefreshToken: 'enc-token' } });

    await deleteAccount(g);

    expect(await testDb.user.findUnique({ where: { id: g } })).toBeNull();
    expect(await getCoupleState(m, rome('12:01'))).toBeNull();
    expect(await testDb.lifeProject.count()).toBe(0);
    expect(await testDb.answer.count()).toBe(0);
    expect(await testDb.pushJob.count({ where: { userId: g } })).toBe(0);
    const push = await testDb.pushJob.findFirstOrThrow({
      where: { userId: m, kind: 'space_closed' },
    });
    expect(push).toMatchObject({
      title: 'Il vostro spazio su Noidue si è chiuso',
      body: 'Giulia ha eliminato il suo account.',
    });
    expect(revokeAppleToken).toHaveBeenCalledWith('enc-token');
    await expect(deleteAccount(g)).resolves.toBeUndefined();
  });

  it('also erases the space the user had left (their answers live there); Giulia is told', async () => {
    const { g, m } = await paired();
    await answer(m, 'Risposta di Marco');
    await leaveCouple(m, rome('21:00'));
    await deleteAccount(m, rome('21:30'));
    expect(await testDb.answer.count()).toBe(0);
    expect(await getCoupleState(g, rome('21:31'))).toBeNull();
    const push = await testDb.pushJob.findFirstOrThrow({
      where: { userId: g, kind: 'space_closed' },
    });
    expect(push).toMatchObject({
      title: 'Il vostro spazio su Noidue si è chiuso',
      body: 'Marco ha eliminato il suo account.',
      scheduledAt: rome('21:30'),
    });
  });

  it('a space left by both is erased without telling anyone', async () => {
    const { g, m } = await paired();
    await leaveCouple(m, rome('21:00'));
    await leaveCouple(g, rome('21:10'));
    await deleteAccount(m, rome('21:30'));
    expect(await testDb.pushJob.count({ where: { kind: 'space_closed' } })).toBe(0);
  });

  it.each([
    ['their space is going', false],
    ['their account is gone too', true],
  ])('both at the same moment, %s: mine still goes', async (_, accountToo) => {
    const { g, m } = await paired();
    const { coupleId } = await testDb.coupleMember.findUniqueOrThrow({ where: { userId: g } });
    // The tests share one connection: my partner's phone gets its own, erases
    // first and holds everything, uncommitted, for a while.
    const other = new PrismaClient({
      datasources: { db: { url: process.env.NOIDUE_TEST_DATABASE_URL! } },
    });
    let release!: () => void;
    const hold = new Promise<void>((r) => (release = r));
    let erased!: () => void;
    const isErased = new Promise<void>((r) => (erased = r));
    const theirs = other.$transaction(
      async (tx) => {
        await tx.couple.delete({ where: { id: coupleId } });
        if (accountToo) await tx.user.delete({ where: { id: m } });
        erased();
        await hold;
      },
      { timeout: 15_000 },
    );
    try {
      await isErased;
      const mine = deleteAccount(g).then(
        () => 'done',
        (e: { code?: string }) => e.code ?? 'error',
      );
      await new Promise((r) => setTimeout(r, 400));
      release();
      await theirs;
      expect(await mine).toBe('done');
      expect(await testDb.user.findUnique({ where: { id: g } })).toBeNull();
      expect(await testDb.couple.count()).toBe(0);
    } finally {
      release();
      await other.$disconnect();
    }
  });

  it('a staff account with audit records is anonymised instead of removed', async () => {
    const { g } = await paired();
    await testDb.adminAction.create({ data: { actorId: g, action: 'user.view' } });
    await testDb.user.update({ where: { id: g }, data: { birthday: '03-07' } });
    await deleteAccount(g);
    const left = await testDb.user.findUniqueOrThrow({ where: { id: g } });
    expect(left).toMatchObject({
      firstName: null,
      name: null,
      birthday: null,
      pushToken: null,
      status: 'SUSPENDED',
      tokenVersion: 1,
    });
    expect(left.email).not.toContain('giulia');
    expect(await testDb.couple.count()).toBe(0);
  });

  it('off the list of the owners, the administration goes with the account', async () => {
    const g = await makeUser('Giulia');
    const now = new Date();
    await testDb.adminAction.create({ data: { actorId: g, action: 'console.sign_in' } });
    await testDb.adminProfile.create({ data: { userId: g, totpSecret: 'x', totpSince: now } });
    await testDb.adminSession.create({
      data: { tokenHash: 'h', userId: g, tokenVersion: 0, seenAt: now, createdAt: now },
    });
    await testDb.adminDevice.create({
      data: { userId: g, endpoint: 'https://fcm.googleapis.com/x', p256dh: 'p', auth: 'a' },
    });
    await deleteAccount(g);
    expect(await testDb.user.count()).toBe(1); // the audit trail keeps an empty row
    expect(await testDb.adminProfile.count()).toBe(0);
    expect(await testDb.adminSession.count()).toBe(0);
    expect(await testDb.adminDevice.count()).toBe(0);
  });
});

describeDb('the owner of the administration erases their app account', () => {
  beforeEach(() => {
    vi.stubEnv('NOIDUE_ADMIN_EMAILS', OWNER);
    vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
    vi.stubEnv('NOIDUE_ADMIN_TOTP_RESET', '');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('the key stays: whoever holds only the address does not get to choose another', async () => {
    const { token, userId } = await signedInOwner();
    await deleteAccount(userId);
    expect(await readSession(token)).toBeNull(); // signed out everywhere
    const back = (await admit(OWNER))!;
    expect(await proposedSecret(back)).toBeNull();
    expect(await readSession(back)).toMatchObject({ userId, step: 'code' });
  });

  it('of the app nothing is left: the row is the one of somebody who never came', async () => {
    const { userId } = await signedInOwner();
    await testDb.user.update({
      where: { id: userId },
      data: {
        firstName: 'Giulia',
        name: 'Giulia Rossi',
        avatarUrl: 'https://example.com/giulia.png',
        photoId: 'photo-1',
        birthday: '03-07',
        pushToken: 'ExponentPushToken[giulia]',
        notificationsEnabled: false,
        lockEnabled: false,
        morningMoodTime: '08:00',
        cycleLastStart: '2026-12-01',
        cycleLength: 28,
        passwordHash: 'hash',
        withdrawalPinHash: 'hash',
      },
    });
    await signInMobile({ sub: 'google-1', email: OWNER, emailVerified: true }, 'google');
    const { inviteCode } = await createCouple(userId);
    const m = await makeUser('Marco');
    await joinCouple(m, inviteCode);
    await testDb.clientWrite.create({ data: { userId, clientId: uuid(), refId: '2026-12-15' } });
    await testDb.verificationCode.create({
      data: { userId, code: 'ABCD2345', type: 'EMAIL_VERIFY', expiresAt: new Date() },
    });
    await testDb.notification.create({
      data: { userId, type: 'x', title: 'Giulia', body: 'x', dedupeKey: 'x' },
    });
    await testDb.notificationPreferences.create({ data: { userId } });

    await deleteAccount(userId);
    // Only what says who it is, and when, sets the two apart.
    const unnamed = (u: User) => ({
      ...u,
      ...{ id: '', email: '', tokenVersion: 0 },
      ...{ emailVerifiedAt: null, createdAt: null, updatedAt: null },
    });
    const left = await testDb.user.findUniqueOrThrow({ where: { id: userId } });
    const never = await testDb.user.create({ data: { email: 'mai@example.com' } });
    expect(left.email).toBe(OWNER);
    expect(unnamed(left)).toEqual(unnamed(never));
    expect(await testDb.oAuthAccount.count()).toBe(0);
    expect(await testDb.couple.count()).toBe(0);
    expect(await testDb.clientWrite.count()).toBe(0);
    expect(await testDb.verificationCode.count()).toBe(0);
    expect(await testDb.notification.count()).toBe(0);
    expect(await testDb.notificationPreferences.count()).toBe(0);
    // The partner is told, as for anybody.
    const told = await testDb.pushJob.findFirstOrThrow({ where: { kind: 'space_closed' } });
    expect(told.userId).toBe(m);
  });

  it('back in the app with the same address, everything begins again', async () => {
    const { userId } = await signedInOwner();
    const giulia = { sub: 'google-1', email: OWNER, emailVerified: true, name: 'Giulia' };
    await signInMobile(giulia, 'google');
    await createCouple(userId);
    await deleteAccount(userId);
    const session = await signInMobile(giulia, 'google');
    expect(session.user).toEqual({ id: userId, firstName: 'Giulia' });
    expect(await getCoupleState(userId)).toBeNull();
    await createCouple(userId);
    expect(await getCoupleState(userId)).toMatchObject({ status: 'WAITING' });
  });
});
