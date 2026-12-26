import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { leaveCouple } from './account';
import { createCouple, joinCouple, updateSettings } from './couple';
import { addCoupleDate, runDatesTick, setBirthday } from './couple-dates';

// Rome in winter (+01:00); in summer `rome` still reads as local + 1 hour.
const rome = (hhmm: string, day: string) => new Date(`${day}T${hhmm}:00+01:00`);
const SETUP = rome('09:00', '2026-12-21');

async function paired() {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await createCouple(g, SETUP);
  await joinCouple(m, c.inviteCode, SETUP);
  await testDb.pushJob.deleteMany(); // « è con te su Noidue »: tested in couple.test.ts
  return { g, m };
}

const pushes = () =>
  testDb.pushJob.findMany({
    orderBy: { userId: 'asc' },
    select: { userId: true, kind: true, title: true, body: true, dedupeKey: true },
  });

describeDb('the reminder the day before', () => {
  it('the anniversary: both partners, with the years', async () => {
    const { g, m } = await paired();
    await updateSettings(g, { since: '2024-12-22' }, SETUP);
    expect(await runDatesTick({ now: rome('10:00', '2026-12-21') })).toEqual({ dates: 2 });
    const sent = await pushes();
    expect(sent.map((p) => p.userId).sort()).toEqual([g, m].sort());
    for (const p of sent) {
      expect(p).toMatchObject({
        kind: 'anniversary_tomorrow',
        title: 'Domani è il vostro anniversario',
        body: '2 anni insieme. Basta un piccolo gesto.',
        dedupeKey: `tomorrow:${p.userId}:2026-12-22`,
      });
    }
  });

  it('a first anniversary says « 1 anno »', async () => {
    const { g } = await paired();
    await updateSettings(g, { since: '2025-12-22' }, SETUP);
    await runDatesTick({ now: rome('11:59', '2026-12-21') });
    expect((await pushes())[0]?.body).toBe('1 anno insieme. Basta un piccolo gesto.');
  });

  it('a birthday: only the partner, by first name', async () => {
    const { g, m } = await paired();
    await setBirthday(g, '12-22', SETUP);
    await runDatesTick({ now: rome('10:30', '2026-12-21') });
    expect(await pushes()).toEqual([
      expect.objectContaining({
        userId: m,
        kind: 'birthday_tomorrow',
        title: 'Domani è il compleanno di Giulia',
      }),
    ]);
  });

  it('a date of the couple: both, and its title never on the lock screen', async () => {
    const { g } = await paired();
    await addCoupleDate(g, { title: 'La prima notte a Siena', date: '2020-12-22' }, SETUP);
    await runDatesTick({ now: rome('10:30', '2026-12-21') });
    const sent = await pushes();
    expect(sent).toHaveLength(2);
    for (const p of sent) {
      expect(p.kind).toBe('date_tomorrow');
      expect(`${p.title} ${p.body}`).not.toMatch(/notte|Siena/);
    }
  });

  it('San Valentino on the 13th of February, once a day however often the clock ticks', async () => {
    await paired();
    await runDatesTick({ now: rome('10:05', '2027-02-13') });
    await runDatesTick({ now: rome('10:10', '2027-02-13') });
    const sent = await pushes();
    expect(sent.map((p) => p.kind)).toEqual(['valentine_tomorrow', 'valentine_tomorrow']);
  });

  it('one notification a day: the anniversary first, then the birthday, then our date', async () => {
    const { g, m } = await paired();
    await setBirthday(g, '02-14', SETUP);
    await addCoupleDate(m, { title: 'Il primo bacio', date: '02-14' }, SETUP);
    await runDatesTick({ now: rome('10:00', '2027-02-13') });
    // No anniversary: Marco hears about Giulia's birthday, Giulia about their date.
    const byUser = Object.fromEntries((await pushes()).map((p) => [p.userId, p.kind]));
    expect(byUser).toEqual({ [m]: 'birthday_tomorrow', [g]: 'date_tomorrow' });

    await testDb.pushJob.deleteMany();
    await updateSettings(g, { since: '2025-02-14' }, SETUP);
    await runDatesTick({ now: rome('10:00', '2027-02-13') });
    expect((await pushes()).map((p) => p.kind)).toEqual([
      'anniversary_tomorrow',
      'anniversary_tomorrow',
    ]);
  });

  it('nothing before 10:00 or from 12:00', async () => {
    const { g } = await paired();
    await updateSettings(g, { since: '2024-12-22' }, SETUP);
    expect(await runDatesTick({ now: rome('09:59', '2026-12-21') })).toEqual({ dates: 0 });
    expect(await runDatesTick({ now: rome('12:00', '2026-12-21') })).toEqual({ dates: 0 });
  });

  it('« Avvisi » off: nothing for that person', async () => {
    const { g, m } = await paired();
    await updateSettings(g, { since: '2024-12-22' }, SETUP);
    await testDb.user.update({ where: { id: m }, data: { notificationsEnabled: false } });
    await runDatesTick({ now: rome('10:00', '2026-12-21') });
    expect((await pushes()).map((p) => p.userId)).toEqual([g]);
  });

  it('nothing for a space still waiting, or closed', async () => {
    const alone = await makeUser('Sara');
    await createCouple(alone, SETUP);
    await updateSettings(alone, { since: '2024-12-22' }, SETUP);
    await setBirthday(alone, '12-22', SETUP);
    const { g, m } = await paired();
    await updateSettings(g, { since: '2024-12-22' }, SETUP);
    await leaveCouple(m, SETUP);
    expect(await runDatesTick({ now: rome('10:00', '2026-12-21') })).toEqual({ dates: 0 });
  });

  it('the 29th of February is remembered on the 27th of a common year', async () => {
    const { g, m } = await paired();
    await setBirthday(g, '02-29', SETUP);
    await runDatesTick({ now: rome('10:00', '2027-02-27') });
    expect((await pushes()).map((p) => [p.userId, p.kind])).toEqual([[m, 'birthday_tomorrow']]);
    await testDb.pushJob.deleteMany();
    // In a leap year it waits for the 28th, the day before the 29th.
    await runDatesTick({ now: rome('10:00', '2028-02-27') });
    expect(await pushes()).toEqual([]);
    await runDatesTick({ now: rome('10:00', '2028-02-28') });
    expect((await pushes()).map((p) => p.dedupeKey)).toEqual([`tomorrow:${m}:2028-02-29`]);
  });

  it('a date still to come counts from its own year', async () => {
    const { g } = await paired();
    await addCoupleDate(g, { title: 'Il matrimonio', date: '2028-06-12' }, SETUP);
    await runDatesTick({ now: rome('10:00', '2027-06-11') });
    expect(await pushes()).toEqual([]);
    await runDatesTick({ now: rome('10:00', '2028-06-11') });
    expect((await pushes()).map((p) => p.kind)).toEqual(['date_tomorrow', 'date_tomorrow']);
  });
});
