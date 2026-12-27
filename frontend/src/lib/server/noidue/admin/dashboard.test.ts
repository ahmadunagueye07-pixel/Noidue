import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { makeCouple } from '@/test-utils/noidue-couples';
import { addDays } from '../day';
import type { CounterName } from './counters';
import { dashboardData } from './dashboard';

/** 27 December 2026, 21:00 in Rome. */
const NOW = new Date('2026-12-27T20:00:00Z');
const TODAY = '2026-12-27';
const day = (delta: number) => addDays(TODAY, delta);

/** Numbers as the evenings left them; the reading of the day is already done. */
async function past(rows: Partial<Record<CounterName, Record<string, number>>>, at = NOW) {
  await testDb.heartbeat.create({ data: { name: 'counters', at } });
  await testDb.dailyCounter.createMany({
    data: Object.entries(rows).flatMap(([name, byDay]) =>
      Object.entries(byDay).map(([d, value]) => ({ name, day: d, value })),
    ),
  });
}
const every = (from: number, to: number, value: number) =>
  Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [day(from + i), value]));

beforeEach(() => vi.stubEnv('NOIDUE_START_DAY', ''));
afterEach(() => vi.unstubAllEnvs());

describeDb('dashboard: before anybody comes', () => {
  it('has no day, no division by zero and no invented number', async () => {
    for (const stage of ['beta', 'production'] as const) {
      const d = await dashboardData(stage, NOW);
      expect(d).toMatchObject({
        stage,
        day: TODAY,
        dayNumber: null,
        users: 0,
        alone: 0,
        couples: 0,
        still: 0,
        bothPerCouple: null,
        before: null,
        day7: null,
        day14: null,
        months: [],
      });
      expect(d.withProject).toEqual({ n: 0, of: 0 });
      expect(d.kept30).toEqual({ n: 0, of: 0 });
    }
    expect((await dashboardData('beta', NOW)).series).toEqual([]);
    expect((await dashboardData('production', NOW)).series).toEqual(Array(30).fill(0));
  });
});

describeDb('dashboard: the beta', () => {
  it('reads the couples themselves the first evening', async () => {
    await makeCouple({ start: TODAY, days: { [TODAY]: [2, 1] } });
    await makeCouple({ start: TODAY, premiumUntil: new Date(NOW.getTime() + 86_400_000) });
    await makeCouple({ start: null });
    expect(await dashboardData('beta', NOW)).toMatchObject({
      dayNumber: 1,
      users: 5,
      alone: 1,
      couples: 2,
      premium: 1,
      trial: 0,
      still: 1,
      today: 1,
      flames: 1,
      series: [1],
    });
  });

  it('counts everything from the first day together', async () => {
    await past({
      newCouples: { [day(-11)]: 4, [day(-9)]: 6 },
      newWithProject: { [day(-11)]: 4, [day(-9)]: 5 },
      couples: { ...every(-11, -10, 4), ...every(-9, 0, 10) },
      users: { [TODAY]: 21 },
      both: every(-11, 0, 3),
      active: { ...every(-11, 0, 4), [TODAY]: 7 },
      active3: { [TODAY]: 8 },
      active7: { [TODAY]: 9 },
      flames: { [day(-5)]: 6, [TODAY]: 7 },
      moods: every(-11, 0, 10),
      projects: { [day(-11)]: 5, [TODAY]: 2 },
      steps: { [day(-1)]: 3 },
      error503: { [day(-30)]: 9, [day(-4)]: 2 },
    });
    const d = await dashboardData('beta', NOW);
    expect(d).toMatchObject({
      dayNumber: 12,
      days: 12,
      users: 21,
      alone: 1,
      still: 8,
      today: 7,
      flames: 7,
      day7: 6,
      day14: null,
      moods: 120,
      projects: 7,
      steps: 3,
      errors503: 2, // the one of before the beta is not its own
      withProject: { n: 9, of: 10 },
      months: [],
    });
    expect(d.series).toEqual([...Array(11).fill(4), 7]);
    // 36 evenings completed out of 108 possible: a third of 12 days.
    expect(d.bothPerCouple).toBeCloseTo(4);
  });

  it('keeps the numbers of day 14 when the days go on', async () => {
    await past({
      newCouples: { [day(-39)]: 10 },
      couples: every(-39, 0, 9),
      active3: { [day(-26)]: 6, [TODAY]: 1 },
      flames: { [day(-33)]: 6, [day(-26)]: 7, [TODAY]: 1 },
      active: every(-39, 0, 5),
    });
    const d = await dashboardData('beta', NOW);
    expect(d.dayNumber).toBe(40);
    expect(d.day7).toBe(6);
    expect(d.day14).toEqual({ still: { n: 6, of: 9 }, flames: 7 });
    expect(d.series).toHaveLength(30); // the last ones only
  });

  it('starts on the day written in the settings, when there is one', async () => {
    await past({ newCouples: { [day(-11)]: 2 }, active: every(-11, 0, 2) });
    vi.stubEnv('NOIDUE_START_DAY', day(-3));
    expect(await dashboardData('beta', NOW)).toMatchObject({ dayNumber: 4, series: [2, 2, 2, 2] });
    vi.stubEnv('NOIDUE_START_DAY', day(2));
    expect(await dashboardData('beta', NOW)).toMatchObject({ dayNumber: null, series: [] });
    vi.stubEnv('NOIDUE_START_DAY', '2026-02-30');
    expect((await dashboardData('beta', NOW)).dayNumber).toBe(12);
  });

  it('a couple that has just left is not still there', async () => {
    await past({
      newCouples: { [day(-3)]: 3 },
      couples: { [TODAY]: 2 },
      users: { [TODAY]: 4 },
      active3: { [TODAY]: 3 },
      active: { [TODAY]: 3 },
      flames: { [TODAY]: 3 },
    });
    expect(await dashboardData('beta', NOW)).toMatchObject({ still: 2, today: 2, flames: 2 });
  });
});

describeDb('dashboard: after the launch', () => {
  it('looks at the last 30 days, and at where they began', async () => {
    await past({
      newCouples: { [day(-70)]: 5, [day(-45)]: 4, [day(-29)]: 6 },
      newWithProject: { [day(-70)]: 5, [day(-29)]: 4 },
      kept30: { [day(-40)]: 5, [day(-15)]: 3 },
      users: { [day(-30)]: 20, [TODAY]: 33 },
      couples: { [day(-30)]: 9, ...every(-29, 0, 15) },
      active7: { [TODAY]: 12 },
      active3: { [TODAY]: 10 },
      active: every(-70, 0, 3),
      moods: every(-70, 0, 2),
      both: every(-29, 0, 5),
      error503: { [day(-30)]: 1, [day(-29)]: 1 },
    });
    const d = await dashboardData('production', NOW);
    expect(d).toMatchObject({
      dayNumber: 71,
      days: 30,
      users: 33,
      alone: 3,
      before: { users: 20, couples: 9 },
      still: 12,
      moods: 60,
      errors503: 1,
      withProject: { n: 9, of: 15 },
      kept30: { n: 3, of: 4 },
      day7: null,
      day14: null,
    });
    expect(d.series).toEqual(Array(30).fill(3));
    expect(d.bothPerCouple).toBeCloseTo(10);
  });

  it('has no trend when nobody was counting 30 days ago', async () => {
    await past({ newCouples: { [day(-10)]: 5 }, users: { [TODAY]: 10 } });
    expect((await dashboardData('production', NOW)).before).toBeNull();
  });

  it('reviews each month since the launch, the latest last', async () => {
    // Launched on 20 October: the third month began on 20 December.
    await past({
      newCouples: { '2026-10-20': 10, '2026-11-25': 4, '2026-12-01': 4 },
      kept30: { '2026-11-19': 7, '2026-12-25': 3 },
      premium: { '2026-11-19': 4, '2026-12-19': 6, '2026-12-20': 1, [TODAY]: 8 },
    });
    expect((await dashboardData('production', NOW)).months).toEqual([
      {
        number: 1,
        from: '2026-10-20',
        to: '2026-11-19',
        current: false,
        premium: 4,
        kept30: { n: 7, of: 10 },
      },
      {
        number: 2,
        from: '2026-11-20',
        to: '2026-12-19',
        current: false,
        premium: 6,
        kept30: { n: 0, of: 0 },
      },
      {
        number: 3,
        from: '2026-12-20',
        to: TODAY,
        current: true,
        premium: 8,
        kept30: { n: 3, of: 4 },
      },
    ]);
  });

  it('shows the last twelve months, with the end of each when it was read', async () => {
    await past({ newCouples: { '2025-08-31': 1 }, premium: { '2026-02-27': 5 } });
    const { months } = await dashboardData('production', NOW);
    expect(months).toHaveLength(12);
    expect(months[0]).toMatchObject({
      number: 5,
      from: '2025-12-31',
      to: '2026-01-30',
      premium: null,
    });
    expect(months[1]).toMatchObject({
      number: 6,
      from: '2026-01-31',
      to: '2026-02-27',
      premium: 5,
    });
    expect(months[2]).toMatchObject({ number: 7, from: '2026-02-28', to: '2026-03-30' });
    expect(months[11]).toMatchObject({ number: 16, from: '2026-11-30', to: TODAY, current: true });
  });
});
