import { expect, it } from 'vitest';
import { describeDb, makeUser } from '@/test-utils/noidue-db';
import { createCouple, getCoupleState, joinCouple } from './couple';
import { shareCycle, unshareCycle } from './cycle';

const rome = (hhmm: string, day = '2026-12-12') => new Date(`${day}T${hhmm}:00+01:00`);

async function paired(): Promise<{ g: string; m: string }> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await createCouple(g, rome('10:00'));
  await joinCouple(m, c.inviteCode, rome('10:00'));
  return { g, m };
}

describeDb('cycle sharing', () => {
  it('the partner sees the next start only while it is shared', async () => {
    const { g, m } = await paired();
    expect((await getCoupleState(m, rome('11:00')))?.partnerCycle).toBeNull();
    await shareCycle(g, { lastStart: '2026-11-21', length: 28 }, rome('11:00'));
    const seen = await getCoupleState(m, rome('11:00'));
    expect(seen?.partnerCycle).toEqual({ nextStart: '2026-12-19' });
    expect(JSON.stringify(seen)).not.toContain('2026-11-21');
    const mine = await getCoupleState(g, rome('11:00'));
    expect(mine?.me.cycleShared).toBe(true);
    expect(mine?.partnerCycle).toBeNull();
    await unshareCycle(g);
    expect((await getCoupleState(m, rome('11:01')))?.partnerCycle).toBeNull();
    expect((await getCoupleState(g, rome('11:01')))?.me.cycleShared).toBe(false);
  });

  it('refuses dates and lengths that make no sense', async () => {
    const { g } = await paired();
    for (const bad of [
      { lastStart: '2026-12-13', length: 28 },
      { lastStart: '2025-12-01', length: 28 },
      { lastStart: '2026-02-30', length: 28 },
      { lastStart: '2026-11-21', length: 20 },
      { lastStart: '2026-11-21', length: 41 },
      { lastStart: '2026-11-21', length: 28.5 },
    ]) {
      await expect(shareCycle(g, bad, rome('11:00'))).rejects.toMatchObject({
        code: 'INVALID_INPUT',
      });
    }
  });

  it('needs a couple space', async () => {
    const g = await makeUser('Giulia');
    await expect(
      shareCycle(g, { lastStart: '2026-11-21', length: 28 }, rome('11:00')),
    ).rejects.toMatchObject({ code: 'NO_COUPLE' });
  });

  it('who opened the space and who joined it', async () => {
    const { g, m } = await paired();
    expect((await getCoupleState(g, rome('11:00')))?.me.role).toBe('CREATOR');
    expect((await getCoupleState(m, rome('11:00')))?.me.role).toBe('JOINER');
  });
});
