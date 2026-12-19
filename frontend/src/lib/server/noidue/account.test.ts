import { expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, getCoupleState, joinCouple } from './couple';
import { deleteAccount, exportData, leaveCouple, purgeClosedCouples } from './account';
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

  it('a staff account with audit records is anonymised instead of removed', async () => {
    const { g } = await paired();
    await testDb.adminAction.create({ data: { actorId: g, action: 'user.view' } });
    await deleteAccount(g);
    const left = await testDb.user.findUniqueOrThrow({ where: { id: g } });
    expect(left).toMatchObject({
      firstName: null,
      name: null,
      pushToken: null,
      status: 'SUSPENDED',
      tokenVersion: 1,
    });
    expect(left.email).not.toContain('giulia');
    expect(await testDb.couple.count()).toBe(0);
  });
});
