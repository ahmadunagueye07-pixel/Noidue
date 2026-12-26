import { describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { deleteAccount, exportData, leaveCouple } from './account';
import { createCouple, getCoupleState, joinCouple } from './couple';
import {
  addCoupleDate,
  DATE_LIMITS,
  deleteCoupleDate,
  monthDaysOf,
  parseDateOfCouple,
  setBirthday,
  updateCoupleDate,
} from './couple-dates';

const rome = (hhmm: string, day = '2026-12-21') => new Date(`${day}T${hhmm}:00+01:00`);
const NOW = rome('11:00');

async function paired(names: [string, string] = ['Giulia', 'Marco']) {
  const [g, m] = [await makeUser(names[0]), await makeUser(names[1])];
  const c = await createCouple(g, rome('10:00'));
  await joinCouple(m, c.inviteCode, rome('10:00'));
  return { g, m, coupleId: c.id };
}

describe('dates of the couple, as the app sends them', () => {
  it('day and month, or the full date when the year is known', () => {
    expect(parseDateOfCouple('04-20', '2026-12-21')).toEqual({ monthDay: '04-20', year: null });
    expect(parseDateOfCouple('2019-04-20', '2026-12-21')).toEqual({
      monthDay: '04-20',
      year: 2019,
    });
    // The 29th of February exists without a year, and in a leap year.
    expect(parseDateOfCouple('02-29', '2026-12-21')).toEqual({ monthDay: '02-29', year: null });
    expect(parseDateOfCouple('2024-02-29', '2026-12-21')?.year).toBe(2024);
    // From 1900 to ten years ahead (a wedding still to come).
    expect(parseDateOfCouple('1900-01-01', '2026-12-21')?.year).toBe(1900);
    expect(parseDateOfCouple('2036-12-31', '2026-12-21')?.year).toBe(2036);
    for (const bad of [
      '02-30',
      '13-01',
      '00-10',
      '2026-02-29',
      '1899-12-31',
      '2037-01-01',
      '14/02',
      '2019-4-20',
      '4-20',
      '',
      '02-29-2020',
    ]) {
      expect(parseDateOfCouple(bad, '2026-12-21'), bad).toBeNull();
    }
  });

  it('the 28th of February also celebrates the 29th, in a common year only', () => {
    expect(monthDaysOf('2027-02-28')).toEqual(['02-28', '02-29']);
    expect(monthDaysOf('2028-02-28')).toEqual(['02-28']);
    expect(monthDaysOf('2028-02-29')).toEqual(['02-29']);
    expect(monthDaysOf('2026-12-22')).toEqual(['12-22']);
  });
});

describeDb('le vostre date', () => {
  it('a date of the couple: both see it, either edits or removes it', async () => {
    const { g, m } = await paired();
    const added = await addCoupleDate(
      g,
      { title: '  Il primo \n  bacio ', date: '2019-04-20' },
      NOW,
    );
    expect(added.dates).toEqual([
      { id: expect.any(String), title: 'Il primo bacio', monthDay: '04-20', year: 2019 },
    ]);
    const id = added.dates[0]!.id;
    expect((await getCoupleState(m, NOW))?.dates).toEqual(added.dates);

    const edited = await updateCoupleDate(m, id, { title: 'Il nostro primo bacio' }, NOW);
    expect(edited.dates[0]).toMatchObject({ title: 'Il nostro primo bacio', year: 2019 });
    const moved = await updateCoupleDate(m, id, { date: '04-21' }, NOW);
    expect(moved.dates[0]).toMatchObject({ monthDay: '04-21', year: null });

    expect((await deleteCoupleDate(g, id, NOW)).dates).toEqual([]);
    await expect(deleteCoupleDate(g, id, NOW)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuses titles and dates that make no sense', async () => {
    const { g } = await paired();
    for (const title of ['', '   ', '\n', 'x'.repeat(DATE_LIMITS.title + 1)]) {
      await expect(addCoupleDate(g, { title, date: '04-20' }, NOW)).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    }
    for (const date of ['02-30', '2026-02-29', '1899-05-01', '2037-01-01', 'domani']) {
      await expect(addCoupleDate(g, { title: 'Noi', date }, NOW)).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    }
    const ok = await addCoupleDate(g, { title: 'x'.repeat(DATE_LIMITS.title), date: '02-29' }, NOW);
    const id = ok.dates[0]!.id;
    await expect(updateCoupleDate(g, id, {}, NOW)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(updateCoupleDate(g, id, { date: '31-12' }, NOW)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    expect(await testDb.coupleDate.count()).toBe(1);
  });

  it('twenty dates at most: one more is refused', async () => {
    const { g, coupleId } = await paired();
    await testDb.coupleDate.createMany({
      data: Array.from({ length: DATE_LIMITS.dates }, (_, i) => ({
        coupleId,
        title: `Data ${i + 1}`,
        monthDay: '05-01',
      })),
    });
    await expect(addCoupleDate(g, { title: 'Una', date: '06-01' }, NOW)).rejects.toMatchObject({
      code: 'TOO_MANY_DATES',
    });
  });

  it('the other phone adding the twentieth at the same moment: never 21', async () => {
    const { g, coupleId } = await paired();
    await testDb.coupleDate.createMany({
      data: Array.from({ length: DATE_LIMITS.dates - 1 }, (_, i) => ({
        coupleId,
        title: `Data ${i + 1}`,
        monthDay: '05-01',
      })),
    });
    // The tests share one connection: the other phone gets its own, adds the
    // twentieth under the couple's lock and holds it, uncommitted, for a while.
    const other = new PrismaClient({
      datasources: { db: { url: process.env.NOIDUE_TEST_DATABASE_URL! } },
    });
    let release!: () => void;
    const hold = new Promise<void>((r) => (release = r));
    let locked!: () => void;
    const isLocked = new Promise<void>((r) => (locked = r));
    const theirs = other.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`dates:${coupleId}`}))`;
        await tx.coupleDate.create({ data: { coupleId, title: 'Ventesima', monthDay: '06-01' } });
        locked();
        await hold;
      },
      { timeout: 15_000 },
    );
    try {
      await isLocked;
      const mine = addCoupleDate(g, { title: 'Ventunesima', date: '06-02' }, NOW);
      const outcome = mine.then(
        () => 'added',
        (e: { code?: string }) => e.code ?? 'error',
      );
      // Without the lock, the count would miss the uncommitted twentieth.
      await new Promise((r) => setTimeout(r, 400));
      release();
      await theirs;
      expect(await outcome).toBe('TOO_MANY_DATES');
      expect(await testDb.coupleDate.count({ where: { coupleId } })).toBe(DATE_LIMITS.dates);
    } finally {
      release();
      await other.$disconnect();
    }
  });

  it('a date of another couple is never found, never changed', async () => {
    const { g } = await paired();
    const other = await paired(['Sara', 'Luca']);
    const id = (await addCoupleDate(g, { title: 'Il primo bacio', date: '04-20' }, NOW)).dates[0]!
      .id;
    await expect(updateCoupleDate(other.g, id, { title: 'Preso' }, NOW)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(deleteCoupleDate(other.m, id, NOW)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await getCoupleState(other.g, NOW))?.dates).toEqual([]);
    expect(await testDb.coupleDate.findUniqueOrThrow({ where: { id } })).toMatchObject({
      title: 'Il primo bacio',
    });
  });

  it('a closed space is read-only, and someone alone has no space', async () => {
    const { g, m } = await paired();
    await leaveCouple(m, NOW);
    await expect(addCoupleDate(g, { title: 'Noi', date: '04-20' }, NOW)).rejects.toMatchObject({
      code: 'COUPLE_CLOSED',
    });
    await expect(setBirthday(g, '03-07', NOW)).rejects.toMatchObject({ code: 'COUPLE_CLOSED' });
    await expect(addCoupleDate(m, { title: 'Noi', date: '04-20' }, NOW)).rejects.toMatchObject({
      code: 'NO_COUPLE',
    });
    await expect(setBirthday(m, '03-07', NOW)).rejects.toMatchObject({ code: 'NO_COUPLE' });
  });

  it('my birthday: day and month only, and my partner sees it', async () => {
    const { g, m } = await paired();
    const mine = await setBirthday(g, '03-07', NOW);
    expect(mine.me.birthday).toBe('03-07');
    expect(mine.partner?.birthday).toBeNull();
    expect((await getCoupleState(m, NOW))?.partner?.birthday).toBe('03-07');
    for (const bad of ['2026-03-07', '3-7', '02-30', '13-01', '03/07']) {
      await expect(setBirthday(g, bad, NOW)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    }
    expect((await setBirthday(g, '02-29', NOW)).me.birthday).toBe('02-29');
    expect((await setBirthday(g, null, NOW)).me.birthday).toBeNull();
    expect((await getCoupleState(m, NOW))?.partner?.birthday).toBeNull();
  });

  it("the export carries our dates and my birthday, never my partner's", async () => {
    const { g, m } = await paired();
    await setBirthday(g, '03-07', NOW);
    await setBirthday(m, '11-02', NOW);
    await addCoupleDate(m, { title: 'Il primo appuntamento', date: '2018-09-15' }, NOW);
    const e = await exportData(g, NOW);
    expect(e.me.birthday).toBe('03-07');
    expect(e.dates).toEqual([
      { id: expect.any(String), title: 'Il primo appuntamento', monthDay: '09-15', year: 2018 },
    ]);
    expect(JSON.stringify(e)).not.toContain('11-02');
  });

  it('deleting an account takes the birthday and the dates of the space with it', async () => {
    const { g } = await paired();
    await setBirthday(g, '03-07', NOW);
    await addCoupleDate(g, { title: 'Il primo bacio', date: '04-20' }, NOW);
    await deleteAccount(g, NOW);
    expect(await testDb.user.count({ where: { birthday: { not: null } } })).toBe(0);
    expect(await testDb.coupleDate.count()).toBe(0);
  });
});
