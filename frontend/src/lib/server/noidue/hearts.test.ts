import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, joinCouple } from './couple';
import type { Mood } from './content';
import { addDays } from './day';
import { markDay } from './day-record';
import { heartOfWeek, listHearts, posterPicture, weekPicture } from './hearts';

// Thursday 12 November 2026, 20:47 in Rome: the two of them begin mid-week.
const START = new Date('2026-11-12T19:47:00Z');
const FIRST = '2026-11-12';
const at = (day: string) => new Date(`${day}T19:47:00Z`);

async function couple(): Promise<{ g: string; m: string; id: string }> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await createCouple(g, START);
  await joinCouple(m, c.inviteCode, START);
  return { g, m, id: c.id };
}
type Couple = Awaited<ReturnType<typeof couple>>;

const mood = (c: Couple, userId: string, day: string, value: Mood) =>
  testDb.mood.create({
    data: { coupleId: c.id, userId, day, value, clientId: crypto.randomUUID() },
  });

async function ask(c: Couple, day: string): Promise<void> {
  const n = await testDb.dailyQuestion.count({ where: { coupleId: c.id } });
  await testDb.dailyQuestion.createMany({
    data: [{ coupleId: c.id, day, questionId: `q${String(n + 1).padStart(3, '0')}` }],
    skipDuplicates: true,
  });
}

async function answer(c: Couple, userId: string, day: string, text = `di ${day}`): Promise<void> {
  await ask(c, day);
  await testDb.answer.create({
    data: { coupleId: c.id, day, userId, text, clientId: crypto.randomUUID() },
  });
  await markDay(testDb, c.id, day, userId, true);
}

describeDb('hearts', () => {
  it('is the same heart on both phones: on the left who opened the space', async () => {
    const c = await couple();
    await mood(c, c.g, '2026-11-13', 'SERENO');
    await mood(c, c.m, '2026-11-13', 'TEMPESTOSO');
    await answer(c, c.m, '2026-11-13');
    const seen = await listHearts(c.g, {}, at('2026-11-14'));
    expect(await listHearts(c.m, {}, at('2026-11-14'))).toEqual(seen);
    expect(seen).toMatchObject({ today: '2026-11-14', first: FIRST, total: 1, nextCursor: null });
    expect(seen.items).toHaveLength(1);
    expect(seen.items[0]!.week).toBe('2026-11-09');
    expect(seen.items[0]!.days.map((d) => d.day)).toEqual(
      Array.from({ length: 7 }, (_, i) => addDays('2026-11-09', i)),
    );
    expect(seen.items[0]!.days[4]).toEqual({
      day: '2026-11-13',
      left: { mood: 'SERENO', crossed: false },
      right: { mood: 'TEMPESTOSO', crossed: true },
    });
  });

  it('newest first: this week even without a thread, then only the weeks that have one', async () => {
    const c = await couple();
    await answer(c, c.g, '2026-11-13');
    await mood(c, c.g, '2026-11-18', 'FELICE'); // a weather alone does not make a heart
    await answer(c, c.m, '2026-11-24');
    const { items, total } = await listHearts(c.g, {}, at('2026-12-01'));
    expect(items.map((h) => h.week)).toEqual(['2026-11-30', '2026-11-23', '2026-11-09']);
    expect(total).toBe(3);
  });

  it('comes page by page, without a gap or a double', async () => {
    const c = await couple();
    for (let i = 0; i < 6; i++) await answer(c, c.g, addDays('2026-11-14', 7 * i));
    const now = at('2026-12-31');
    const weeks: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
      const r = await listHearts(c.m, { limit: 3, ...(cursor ? { cursor } : {}) }, now);
      expect(r.total).toBe(7); // six woven, and this week's
      weeks.push(...r.items.map((h) => h.week));
      if (!r.nextCursor) break;
      cursor = r.nextCursor;
    }
    expect(weeks).toEqual([
      '2026-12-28',
      ...Array.from({ length: 6 }, (_, i) => addDays('2026-12-14', -7 * i)),
    ]);
  });

  it("another couple's hearts are not in it", async () => {
    const c = await couple();
    await answer(c, c.g, '2026-11-13');
    const [a, b] = [await makeUser('Anna'), await makeUser('Luca')];
    const other = await createCouple(a, START);
    await joinCouple(b, other.inviteCode, START);
    const { items, total } = await listHearts(a, {}, at('2026-11-14'));
    expect(total).toBe(1);
    expect(items[0]!.days.some((d) => d.left.crossed || d.right.crossed)).toBe(false);
    expect((await heartOfWeek(a, '2026-11-09', at('2026-11-14'))).evenings).toEqual([]);
  });

  it('GOLDEN RULE: an evening gives the other answer only with mine', async () => {
    const c = await couple();
    await answer(c, c.m, '2026-11-13', 'SEGRETO-MARCO');
    await answer(c, c.g, '2026-11-14', 'la mia');
    await answer(c, c.m, '2026-11-14', 'la sua');
    await ask(c, '2026-11-15');
    const g = await heartOfWeek(c.g, '2026-11-09', at('2026-11-16'));
    expect(JSON.stringify(g)).not.toContain('SEGRETO-MARCO');
    expect(g.days[4]!.right.crossed).toBe(true); // that there is an answer is no secret
    expect(g.evenings.map((e) => e.day)).toEqual(['2026-11-13', '2026-11-14', '2026-11-15']);
    expect(g.evenings[0]).toMatchObject({ numero: 1 });
    expect(g.evenings[0]).not.toHaveProperty('mine');
    expect(g.evenings[0]).not.toHaveProperty('partner');
    expect(g.evenings[1]).toMatchObject({ numero: 2, mine: 'la mia', partner: 'la sua' });
    const m = await heartOfWeek(c.m, '2026-11-09', at('2026-11-16'));
    expect(m.evenings[0]).toMatchObject({ mine: 'SEGRETO-MARCO' });
    expect(m.evenings[0]).not.toHaveProperty('partner');
  });

  it("tonight's evening stays in Domanda", async () => {
    const c = await couple();
    await answer(c, c.g, '2026-11-14', 'STASERA-GIULIA');
    await answer(c, c.m, '2026-11-14', 'STASERA-MARCO');
    const tonight = await heartOfWeek(c.g, '2026-11-09', at('2026-11-14'));
    expect(tonight.evenings).toEqual([]);
    expect(JSON.stringify(tonight)).not.toContain('STASERA');
    expect(tonight.days[5]).toMatchObject({ left: { crossed: true }, right: { crossed: true } });
  });

  it('the bulletin comes with the finished heart: both answered on Sunday, or the week is over', async () => {
    const c = await couple();
    await mood(c, c.g, '2026-11-13', 'FELICE');
    await answer(c, c.g, '2026-11-13');
    await answer(c, c.g, '2026-11-15');
    const bulletin = async (day: string) =>
      (await heartOfWeek(c.g, '2026-11-09', at(day))).bulletin;
    expect(await bulletin('2026-11-14')).toBeNull();
    expect(await bulletin('2026-11-15')).toBeNull(); // Marco has not answered yet
    await answer(c, c.m, '2026-11-15');
    const sunday = await bulletin('2026-11-15');
    expect(sunday).toMatchObject({ text: "Venerdì c'era il sole.", forecast: expect.any(String) });
    expect(await bulletin('2026-11-16')).toEqual(sunday);
    expect(await bulletin('2026-12-25')).toMatchObject({ text: sunday!.text, forecast: null });
  });

  it('only a week of the two of them: a Monday, already begun', async () => {
    const c = await couple();
    const now = at('2026-11-18');
    expect(await heartOfWeek(c.g, '2026-11-16', now)).toMatchObject({ first: FIRST, evenings: [] });
    for (const bad of ['2026-11-17', '2026-11-23', '2026-02-30', 'ieri', ''])
      await expect(heartOfWeek(c.g, bad, now), bad).rejects.toMatchObject({ code: 'INVALID_DAY' });
    await expect(heartOfWeek(c.g, '2026-11-02', now)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describeDb('what the images are drawn from', () => {
  const thread = (w: { left: { state: string }[]; right: { state: string }[] }) => ({
    left: w.left.map((t) => t.state).join(' '),
    right: w.right.map((t) => t.state).join(' '),
  });

  it('is one week, the same from both phones, with nothing of what was written', async () => {
    const c = await couple();
    await mood(c, c.g, '2026-11-13', 'SERENO');
    await answer(c, c.g, '2026-11-13', 'SEGRETO');
    await answer(c, c.m, '2026-11-14', 'SEGRETO');
    const seen = await weekPicture(c.g, '2026-11-09', at('2026-11-20'));
    expect(await weekPicture(c.m, '2026-11-09', at('2026-11-20'))).toEqual(seen);
    expect(seen).toMatchObject({ names: ['Giulia', 'Marco'], week: '2026-11-09' });
    expect(thread(seen.weave)).toEqual({
      left: 'before before before missed passed missed missed',
      right: 'before before before missed missed passed missed',
    });
    expect(seen.weave.left[4]!.color).toBe('#ddb765');
    expect(JSON.stringify(seen)).not.toContain('SEGRETO');
  });

  it('refuses a week that is not one of theirs', async () => {
    const c = await couple();
    const ask = (week: string) => weekPicture(c.g, week, at('2026-11-20'));
    await expect(ask('2026-11-10')).rejects.toMatchObject({ code: 'INVALID_DAY' });
    await expect(ask('2026-11-23')).rejects.toMatchObject({ code: 'INVALID_DAY' });
    await expect(ask('2026-11-02')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('is every finished heart, oldest first, without the weeks that have none', async () => {
    const c = await couple();
    await answer(c, c.m, '2026-11-14');
    await answer(c, c.g, '2026-11-25');
    await answer(c, c.g, '2026-12-01');
    const weeks = async (now: string) =>
      (await posterPicture(c.m, at(now))).hearts.map((h) => h.week);
    expect(await weeks('2026-12-02')).toEqual(['2026-11-09', '2026-11-23']);
    // The one under way joins them as soon as it is finished.
    await answer(c, c.g, '2026-12-06');
    expect(await weeks('2026-12-06')).toEqual(['2026-11-09', '2026-11-23']);
    await answer(c, c.m, '2026-12-06');
    expect(await weeks('2026-12-06')).toEqual(['2026-11-09', '2026-11-23', '2026-11-30']);
    expect((await posterPicture(c.g, at('2026-12-06'))).names).toEqual(['Giulia', 'Marco']);
  });

  it('is the last year of hearts, never more', async () => {
    const c = await couple();
    const weeks = Array.from({ length: 54 }, (_, i) => addDays('2026-11-16', i * 7));
    await testDb.dayRecord.createMany({
      data: weeks.map((day) => ({
        coupleId: c.id,
        day,
        presentUserIds: [c.g],
        answeredUserIds: [c.g],
      })),
    });
    const { hearts } = await posterPicture(c.g, at('2027-11-24'));
    expect(hearts.map((h) => h.week)).toEqual(weeks.slice(1, 53));
  });

  it('is nothing before the first finished heart', async () => {
    const c = await couple();
    await answer(c, c.g, '2026-11-13');
    await expect(posterPicture(c.g, at('2026-11-14'))).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});
