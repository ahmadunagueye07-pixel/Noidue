import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { exportData } from './account';
import { createCouple, joinCouple } from './couple';
import { markJourneyStep } from './journey';
import { buildToday, listArchive, sealAnswer, setReaction } from './ritual';

// 12 Dec 2026, Rome is UTC+1.
const EVENING = new Date('2026-12-12T19:47:00Z');
const NEXT_EVENING = new Date('2026-12-13T19:47:00Z');
const DAY = '2026-12-12';
const uuid = () => crypto.randomUUID();

async function couple(): Promise<{ g: string; m: string }> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await createCouple(g, EVENING);
  await joinCouple(m, c.inviteCode, EVENING);
  await buildToday(g, EVENING);
  return { g, m };
}

const seal = (u: string, text: string, at = EVENING, day = DAY) =>
  sealAnswer(u, { day, text, clientId: uuid() }, at);

describeDb('reactions', () => {
  it('GOLDEN RULE: no reaction before both answers are sealed', async () => {
    const { g, m } = await couple();
    await expect(setReaction(g, { day: DAY, kind: 'CUORE' }, EVENING)).rejects.toMatchObject({
      code: 'NOT_YET',
    });
    await seal(m, 'La mia');
    await expect(setReaction(m, { day: DAY, kind: 'CUORE' }, EVENING)).rejects.toMatchObject({
      code: 'NOT_YET',
    });
    expect((await buildToday(m, EVENING)).reactions).toBeUndefined();
    expect(await testDb.reaction.count()).toBe(0);
  });

  it('once both are open: one reaction each, seen from both sides', async () => {
    const { g, m } = await couple();
    await seal(g, 'A');
    await seal(m, 'B');
    expect(await setReaction(g, { day: DAY, kind: 'ANCHIO' }, EVENING)).toEqual({
      mine: 'ANCHIO',
      partner: null,
    });
    expect((await buildToday(m, EVENING)).reactions).toEqual({ mine: null, partner: 'ANCHIO' });
    await setReaction(g, { day: DAY, kind: 'CUORE' }, EVENING);
    await setReaction(m, { day: DAY, kind: 'GRAZIE' }, EVENING);
    expect((await buildToday(g, EVENING)).reactions).toEqual({ mine: 'CUORE', partner: 'GRAZIE' });
    expect(await testDb.reaction.count()).toBe(2);
  });

  it('can be taken back; the partner is told once per day, never with the reaction', async () => {
    const { g, m } = await couple();
    await seal(g, 'A');
    await seal(m, 'B');
    await setReaction(g, { day: DAY, kind: 'SORRISO' }, EVENING);
    await setReaction(g, { day: DAY, kind: 'CUORE' }, EVENING);
    expect(await setReaction(g, { day: DAY, kind: null }, EVENING)).toEqual({
      mine: null,
      partner: null,
    });
    const pushes = await testDb.pushJob.findMany({ where: { kind: 'partner_reacted' } });
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ userId: m, title: 'Giulia ha reagito alla tua risposta' });
    expect(JSON.stringify(pushes)).not.toMatch(/CUORE|SORRISO/);
  });

  it('a future day is refused', async () => {
    const { g } = await couple();
    await expect(
      setReaction(g, { day: '2026-12-13', kind: 'CUORE' }, EVENING),
    ).rejects.toMatchObject({
      code: 'INVALID_DAY',
    });
  });

  it('the archive shows reactions, and counts the questions answered together and the series', async () => {
    const { g, m } = await couple();
    await seal(g, 'A');
    await seal(m, 'B');
    await setReaction(m, { day: DAY, kind: 'CUORE' }, EVENING);
    await buildToday(g, NEXT_EVENING);
    await seal(g, 'solo io', NEXT_EVENING, '2026-12-13');
    const a = await listArchive(g, {}, new Date('2026-12-14T09:00:00Z'));
    expect(a.items.map((i) => i.day)).toEqual(['2026-12-13', '2026-12-12']);
    expect(a.items[1]!.reactions).toEqual({ mine: null, partner: 'CUORE' });
    expect(a.items[0]!.reactions).toBeUndefined();
    expect(a.stats).toEqual({ together: 1, streak: 0 });
    const b = await listArchive(g, {}, NEXT_EVENING);
    expect(b.stats).toEqual({ together: 1, streak: 1 });
  });

  it('the export carries my reactions, the journeys, and never a reaction before both answered', async () => {
    const { g, m } = await couple();
    await seal(g, 'A');
    await seal(m, 'B');
    await setReaction(g, { day: DAY, kind: 'GRAZIE' }, EVENING);
    await markJourneyStep(m, {}, EVENING);
    const out = await exportData(g, EVENING);
    expect(out.days.find((d) => d.day === DAY)!.reactions).toEqual({
      mine: 'GRAZIE',
      partner: null,
    });
    expect(out.journeys).toEqual([
      { title: 'Comunicazione', startDay: DAY, evenings: 1, phrase: null },
    ]);
  });
});
