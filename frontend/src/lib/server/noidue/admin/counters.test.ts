import { expect, it } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { makeCouple } from '@/test-utils/noidue-couples';
import { addDays } from '../day';
import { adminDay, bump, readCounters, refreshCounters } from './counters';

/** 27 December 2026, 21:00 in Rome. */
const NOW = new Date('2026-12-27T20:00:00Z');
const TODAY = '2026-12-27';
const day = (delta: number) => addDays(TODAY, delta);
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const inDays = (d: number) => later(d * 24 * 60);

async function value(name: Parameters<typeof bump>[0] | string, d = TODAY): Promise<number> {
  return (await readCounters(d, d)).get(name as never)?.get(d) ?? 0;
}

describeDb('bump: something happened', () => {
  it('adds up during the day, whoever comes at the same time', async () => {
    await Promise.all(Array.from({ length: 12 }, () => bump('error503', 1, NOW)));
    await bump('session.android', 5, NOW);
    expect(await value('error503')).toBe(12);
    expect(await value('session.android')).toBe(5);
  });

  it('belongs to the day of Rome, not to the day of the server', async () => {
    // 23:30 UTC: already the 28th in Rome.
    await bump('error500', 1, new Date('2026-12-27T23:30:00Z'));
    expect(await value('error500', TODAY)).toBe(0);
    expect(await value('error500', day(1))).toBe(1);
    expect(adminDay(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02');
  });
});

describeDb('refreshCounters: what each day was', () => {
  it('nobody yet: nothing breaks, and nothing is invented', async () => {
    await refreshCounters(NOW);
    expect(await value('active')).toBe(0);
    expect(await value('users')).toBe(0);
  });

  it('active: at least one of the two took part; both: the two answered', async () => {
    await makeCouple({ start: day(-2), days: { [day(-1)]: [1, 0], [TODAY]: [2, 1] } });
    await makeCouple({ start: day(-2), days: { [day(-1)]: [2, 2], [TODAY]: [2, 2] } });
    await makeCouple({ start: day(-2) });
    await refreshCounters(NOW);
    expect([await value('active', day(-1)), await value('active')]).toEqual([2, 2]);
    expect([await value('both', day(-1)), await value('both')]).toEqual([1, 1]);
  });

  it('a flame is alive when the two were there today, or the day before', async () => {
    await makeCouple({ start: day(-4), days: { [day(-3)]: [2, 0] } });
    await makeCouple({ start: day(-4), days: { [day(-1)]: [1, 1], [TODAY]: [1, 1] } });
    await refreshCounters(NOW);
    expect(await value('flames', day(-4))).toBe(0);
    expect(await value('flames', day(-3))).toBe(1);
    expect(await value('flames', day(-2))).toBe(1); // still to be saved this evening
    expect(await value('flames', day(-1))).toBe(0);
    expect(await value('flames')).toBe(0);
  });

  it('still there: a sign in the last three days, or in the last seven', async () => {
    await makeCouple({ start: day(-9), days: { [TODAY]: [1, 0] } });
    await makeCouple({ start: day(-9), days: { [day(-2)]: [2, 2], [day(-8)]: [2, 2] } });
    await makeCouple({ start: day(-9), days: { [day(-3)]: [1, 1] } });
    await makeCouple({ start: day(-9), days: { [day(-6)]: [1, 1] } });
    await makeCouple({ start: day(-9), days: { [day(-7)]: [1, 1] } });
    await makeCouple({ start: day(-9), days: { [TODAY]: [2, 2] }, closedAt: later(-5) });
    await refreshCounters(NOW);
    expect([await value('active3'), await value('active7')]).toEqual([2, 4]);
    // As it was three days ago, too.
    expect([await value('active3', day(-3)), await value('active7', day(-3))]).toEqual([1, 4]);
  });

  it('a couple that waits, or whose space is closed, has no flame', async () => {
    await makeCouple({ start: null, days: { [TODAY]: [1, 1] } });
    await makeCouple({
      start: day(-5),
      days: { [day(-1)]: [2, 2] },
      closedAt: later(-60),
    });
    await refreshCounters(NOW);
    expect(await value('active')).toBe(0);
    expect(await value('flames')).toBe(0);
  });

  it('new couples, and those that began with a project', async () => {
    const make = async (created: string) => {
      const c = await makeCouple({ start: day(-3) });
      await testDb.lifeProject.create({
        data: { coupleId: c.id, type: 'CASA', title: 'x', createdAt: new Date(created) },
      });
    };
    await make(`${day(-6)}T09:00:00Z`); // chosen while waiting for the partner
    await make(`${day(-2)}T22:30:00Z`); // the next day, 23:30 in Rome
    await make(`${day(-1)}T09:00:00Z`); // later
    await makeCouple({ start: day(-3) });
    await refreshCounters(NOW);
    expect(await value('newCouples', day(-3))).toBe(4);
    expect(await value('newWithProject', day(-3))).toBe(2);
  });

  it('weather, projects and steps of the day', async () => {
    const c = await makeCouple({ start: day(-5) });
    for (const [i, userId] of c.users.entries())
      await testDb.mood.create({
        data: { coupleId: c.id, userId, day: TODAY, value: 'SERENO', clientId: `m${i}` },
      });
    await testDb.lifeProject.create({
      data: {
        coupleId: c.id,
        type: 'CASA',
        title: 'x',
        createdAt: later(-120),
        steps: {
          create: [
            { position: 0, title: 'fatta', doneAt: later(-30) },
            { position: 1, title: 'no' },
          ],
        },
      },
    });
    await refreshCounters(NOW);
    expect([await value('moods'), await value('projects'), await value('steps')]).toEqual([
      2, 1, 1,
    ]);
  });

  it('kept30: a sign in the week that ends 30 days after the first day', async () => {
    await makeCouple({ start: day(-30), days: { [day(-6)]: [1, 0] } });
    await makeCouple({ start: day(-30), days: { [day(-7)]: [2, 2] } });
    await makeCouple({ start: day(-30), days: { [TODAY]: [1, 1] } });
    await refreshCounters(NOW);
    expect(await value('newCouples', day(-30))).toBe(3);
    expect(await value('kept30')).toBe(2);
  });

  it('how many there are at the end of the day: accounts, couples, Premium, trials', async () => {
    await makeCouple({ start: day(-1), premiumUntil: inDays(30) });
    await makeCouple({ start: day(-1), trialEndsAt: inDays(3) });
    await makeCouple({ start: day(-1), premiumUntil: inDays(30), trialEndsAt: inDays(3) });
    await makeCouple({ start: day(-1), premiumUntil: inDays(-1) });
    await makeCouple({ start: null });
    await makeCouple({ start: day(-9), closedAt: inDays(-2), premiumUntil: inDays(30) });
    await refreshCounters(NOW);
    expect(await value('users')).toBe(4 * 2 + 1 + 2);
    expect(await value('couples')).toBe(4);
    expect(await value('couples', day(-2))).toBe(0);
    expect(await value('premium')).toBe(2);
    expect(await value('trial')).toBe(1);
    // Nobody can say afterwards who was Premium yesterday.
    expect(await value('premium', day(-1))).toBe(0);
  });

  it('the night the clock changes, a day ends at midnight in Rome', async () => {
    await makeCouple({ start: '2027-03-27' });
    const alone = (createdAt: string) =>
      makeCouple({ start: null, createdAt: new Date(createdAt) });
    await alone('2027-03-27T22:59:00Z'); // 23:59, winter time
    await alone('2027-03-28T21:59:00Z'); // 23:59, summer time
    await alone('2027-03-28T22:01:00Z'); // the next day
    await refreshCounters(new Date('2027-03-30T10:00:00Z'));
    const days = ['2027-03-27', '2027-03-28', '2027-03-29', '2027-03-30'];
    expect(await Promise.all(days.map((d) => value('users', d)))).toEqual([3, 4, 5, 5]);
    expect((await readCounters('2027-03-01', '2027-04-30')).get('users')?.size).toBe(4);
  });

  it('counts people, not the accounts that only open the administration', async () => {
    const admin = await testDb.user.create({
      data: { email: 'porteur@example.com', emailVerifiedAt: NOW, createdAt: NOW },
    });
    await testDb.adminProfile.create({ data: { userId: admin.id } });
    await testDb.user.create({
      data: {
        email: 'deleted+x@noidue.invalid',
        emailVerifiedAt: NOW,
        status: 'SUSPENDED',
        createdAt: NOW,
      },
    });
    // A sign-up on the web that was never confirmed.
    await testDb.user.create({ data: { email: 'nessuno@example.com', createdAt: NOW } });
    // The owner who also uses the app, still without a partner.
    const both = await testDb.user.create({
      data: {
        email: 'giulia@example.com',
        firstName: 'Giulia',
        emailVerifiedAt: NOW,
        createdAt: NOW,
      },
    });
    await testDb.adminProfile.create({ data: { userId: both.id } });
    await refreshCounters(NOW);
    expect(await value('users')).toBe(1);
  });
});

describeDb('the past stays as it was', () => {
  it('reading twice changes nothing', async () => {
    await makeCouple({ start: day(-2), days: { [TODAY]: [2, 2] } });
    await refreshCounters(NOW);
    await refreshCounters(later(10));
    expect(await value('active')).toBe(1);
    expect(await value('newCouples', day(-2))).toBe(1);
    expect(await value('couples')).toBe(1);
  });

  it('a couple that erases its account does not rewrite the days before', async () => {
    const days: Record<string, [number, number]> = { [day(-1)]: [2, 2], [TODAY]: [2, 2] };
    const c = await makeCouple({ start: day(-1), days });
    await makeCouple({ start: day(-1), days });
    await refreshCounters(NOW);
    await testDb.couple.delete({ where: { id: c.id } });
    await testDb.user.deleteMany({ where: { id: { in: c.users } } });
    await refreshCounters(later(10));
    expect(await value('newCouples', day(-1))).toBe(2);
    expect([await value('active', day(-1)), await value('active')]).toEqual([2, 2]);
    // But there is one couple less from now on.
    expect([await value('couples', day(-1)), await value('couples')]).toEqual([2, 1]);
    expect([await value('users', day(-1)), await value('users')]).toEqual([4, 2]);
  });

  it('an answer written offline counts on its evening, for three days', async () => {
    const c = await makeCouple({ start: day(-10), days: { [day(-9)]: [1, 1] } });
    await refreshCounters(NOW);
    const late = (d: string) =>
      testDb.dayRecord.create({
        data: { coupleId: c.id, day: d, presentUserIds: c.users, answeredUserIds: c.users },
      });
    await late(day(-3));
    await late(day(-5));
    await refreshCounters(later(10));
    expect(await value('both', day(-3))).toBe(1);
    expect(await value('both', day(-5))).toBe(0);
  });

  it('days without a visit are filled at the next one', async () => {
    const c = await makeCouple({ start: day(-1), days: { [TODAY]: [2, 2] } });
    await refreshCounters(NOW);
    for (const d of [1, 2, 3, 4, 5, 6])
      await testDb.dayRecord.create({
        data: { coupleId: c.id, day: day(d), presentUserIds: c.users, answeredUserIds: [] },
      });
    await refreshCounters(inDays(7));
    for (const d of [1, 2, 3, 4, 5, 6]) expect(await value('active', day(d))).toBe(1);
    expect(await value('couples', day(4))).toBe(1);
    // The day after the last visit, nobody knows how many were Premium.
    expect((await readCounters(day(1), day(6))).get('premium')?.size ?? 0).toBe(0);
  });

  it('is not computed again when it has just been', async () => {
    const c = await makeCouple({ start: day(-1) });
    await refreshCounters(NOW);
    await testDb.dayRecord.create({
      data: { coupleId: c.id, day: TODAY, presentUserIds: c.users, answeredUserIds: [] },
    });
    await refreshCounters(new Date(NOW.getTime() + 20_000));
    expect(await value('active')).toBe(0);
    await refreshCounters(later(2));
    expect(await value('active')).toBe(1);
  });

  it('two visits at the same moment give the same numbers', async () => {
    await makeCouple({ start: day(-1), days: { [TODAY]: [2, 2] } });
    await Promise.all([refreshCounters(NOW), refreshCounters(NOW), refreshCounters(NOW)]);
    expect(await value('active')).toBe(1);
  });
});
