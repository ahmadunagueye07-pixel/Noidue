import { describe, expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, joinCouple } from './couple';
import {
  buildGiochi,
  getCasa,
  isPremium,
  markPlayed,
  markSfida,
  pickCasa,
  startCasa,
} from './games';
import { CASA, GAMES, sfidaOf, weekStart } from './games-content';
import { saveOnboardingProjects } from './projects';
import { buildToday, sealAnswer } from './ritual';

// Rome is UTC+1 in December. 14 Dec 2026 is a Monday.
const at = (day: string, time = '19:47') => new Date(`${day}T${time}:00Z`);
const MON = at('2026-12-14');

async function couple(names = ['Giulia', 'Marco']): Promise<{ g: string; m: string; id: string }> {
  const [g, m] = [await makeUser(names[0]!), await makeUser(names[1]!)];
  const c = await createCouple(g, MON);
  await joinCouple(m, c.inviteCode, MON);
  return { g, m, id: c.id };
}

describe('games content', () => {
  it('ten games, two of them Premium, all with a rule and a mood', () => {
    expect(GAMES).toHaveLength(10);
    expect(GAMES.filter((g) => g.premium).map((g) => g.id)).toEqual(['sfida', 'desideri']);
    for (const g of GAMES) {
      expect(g.rule.length).toBeGreaterThan(20);
      expect(g.tags.length).toBeGreaterThan(0);
    }
    expect(GAMES.filter((g) => g.tags.includes('Torridi')).every((g) => g.premium)).toBe(true);
  });

  it('weeks start on Monday; one challenge per week, the same for every couple', () => {
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(sfidaOf('2026-12-14')).toEqual(sfidaOf('2026-12-14'));
    expect(sfidaOf('2026-12-14')).not.toEqual(sfidaOf('2026-12-21'));
  });

  it('three rooms of three choices', () => {
    expect(CASA.map((r) => r.opts.length)).toEqual([3, 3, 3]);
  });

  it('Premium while paid or during the trial only', () => {
    const now = MON;
    const later = new Date(now.getTime() + 1000);
    const before = new Date(now.getTime() - 1000);
    expect(isPremium({ premiumUntil: null, trialEndsAt: null }, now)).toBe(false);
    expect(isPremium({ premiumUntil: later, trialEndsAt: null }, now)).toBe(true);
    expect(isPremium({ premiumUntil: null, trialEndsAt: later }, now)).toBe(true);
    expect(isPremium({ premiumUntil: before, trialEndsAt: before }, now)).toBe(false);
  });
});

describeDb('giochi', () => {
  it('first visit: nothing played, Premium rules hidden, Casa linked to the project', async () => {
    const { g } = await couple();
    await saveOnboardingProjects(g, [{ type: 'CASA', title: 'Casa' }], [], MON);
    const v = await buildGiochi(g, MON);
    expect(v).toMatchObject({
      premium: false,
      firstTime: true,
      playedToday: [],
      hasCasaProject: true,
    });
    expect(v.games.find((x) => x.id === 'desideri')!.rule).toBeNull();
    expect(v.games.find((x) => x.id === 'quanto')!.rule).toContain('dieci domande');
    expect(v.sfida).toMatchObject({ week: '2026-12-14', days: [], target: 3 });
    expect(v.ricordo).toBeNull();
  });

  it('a game played by one counts for both, today only', async () => {
    const { g, m } = await couple();
    await markPlayed(g, 'complimento', MON);
    await markPlayed(m, 'complimento', MON);
    expect((await buildGiochi(m, MON)).playedToday).toEqual(['complimento']);
    expect((await buildGiochi(m, MON)).firstTime).toBe(false);
    expect((await buildGiochi(g, at('2026-12-15'))).playedToday).toEqual([]);
  });

  it('Premium games are refused without Premium, open with the trial', async () => {
    const { g, id } = await couple();
    await expect(markPlayed(g, 'desideri', MON)).rejects.toMatchObject({
      code: 'PREMIUM_REQUIRED',
    });
    await expect(markPlayed(g, 'nope', MON)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await testDb.couple.update({
      where: { id },
      data: { trialEndsAt: new Date(MON.getTime() + 7 * 86_400_000) },
    });
    const v = await markPlayed(g, 'desideri', MON);
    expect(v.premium).toBe(true);
    expect(v.games.find((x) => x.id === 'desideri')!.rule).toContain('desideri');
  });

  it('the weekly challenge: one evening each day, three at most, reset on Monday', async () => {
    const { g, m } = await couple();
    await markSfida(g, MON);
    await markSfida(m, MON);
    expect((await buildGiochi(g, MON)).sfida.days).toEqual(['2026-12-14']);
    await markSfida(g, at('2026-12-15'));
    await Promise.all([markSfida(g, at('2026-12-16')), markSfida(m, at('2026-12-16'))]);
    const full = await markSfida(m, at('2026-12-17'));
    expect(full.sfida.days).toEqual(['2026-12-14', '2026-12-15', '2026-12-16']);
    expect((await buildGiochi(g, at('2026-12-21'))).sfida.days).toEqual([]);
  });

  it('Ricordi a sorpresa: only a past day both answered, never one alone', async () => {
    const { g, m } = await couple();
    const d1 = at('2026-12-14');
    await buildToday(g, d1);
    await sealAnswer(
      g,
      { day: '2026-12-14', text: 'solo Giulia', clientId: crypto.randomUUID() },
      d1,
    );
    const d2 = at('2026-12-15');
    await buildToday(g, d2);
    await sealAnswer(g, { day: '2026-12-15', text: 'G2', clientId: crypto.randomUUID() }, d2);
    await sealAnswer(m, { day: '2026-12-15', text: 'M2', clientId: crypto.randomUUID() }, d2);
    expect((await buildGiochi(g, d2)).ricordo).toBeNull(); // today is not a memory yet
    const r = (await buildGiochi(m, at('2026-12-16'))).ricordo;
    expect(r).toMatchObject({ day: '2026-12-15', numero: 2, mine: 'M2', partner: 'G2' });
    expect(JSON.stringify(r)).not.toContain('solo Giulia');
  });
});

describeDb('casa dei sogni', () => {
  it('GOLDEN RULE: my choice stays sealed until the partner chooses too', async () => {
    const { g, m } = await couple();
    const s = await startCasa(g, MON);
    expect((await startCasa(m, MON)).id).toBe(s.id);
    const afterG = await pickCasa(g, { sessionId: s.id, round: 0, choice: 1 }, MON);
    expect(afterG.picks[0]).toEqual({ mine: 1, partnerPicked: false });
    const seenByM = await getCasa(m);
    expect(seenByM!.picks[0]).toEqual({ mine: null, partnerPicked: true });
    expect(JSON.stringify(seenByM!.picks)).not.toContain('"partner":');
    const afterM = await pickCasa(m, { sessionId: s.id, round: 0, choice: 0 }, MON);
    expect(afterM.picks[0]).toEqual({ mine: 0, partnerPicked: true, partner: 1 });
    expect((await getCasa(g))!.picks[0]).toEqual({ mine: 1, partnerPicked: true, partner: 0 });
  });

  it('a sealed choice never changes; rooms go in order; bad input is refused', async () => {
    const { g } = await couple();
    const s = await startCasa(g, MON);
    await expect(pickCasa(g, { sessionId: s.id, round: 1, choice: 0 }, MON)).rejects.toMatchObject({
      code: 'OUT_OF_ORDER',
    });
    await pickCasa(g, { sessionId: s.id, round: 0, choice: 2 }, MON);
    expect((await pickCasa(g, { sessionId: s.id, round: 0, choice: 0 }, MON)).picks[0]!.mine).toBe(
      2,
    );
    await expect(pickCasa(g, { sessionId: s.id, round: 0, choice: 3 }, MON)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(pickCasa(g, { sessionId: s.id, round: 3, choice: 0 }, MON)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it('six choices end the game; the next « Iniziamo » starts a new one; it counts as played', async () => {
    const { g, m } = await couple();
    const s = await startCasa(g, MON);
    for (const r of [0, 1, 2]) {
      await pickCasa(g, { sessionId: s.id, round: r, choice: r }, MON);
      await pickCasa(m, { sessionId: s.id, round: r, choice: 0 }, MON);
    }
    expect((await getCasa(g))!.finished).toBe(true);
    expect((await buildGiochi(m, MON)).playedToday).toEqual(['casa']);
    const next = await startCasa(m, at('2026-12-15'));
    expect(next.id).not.toBe(s.id);
    expect(next.picks.every((p) => p.mine === null && !p.partnerPicked)).toBe(true);
  });

  it('both choosing the last room at the same moment still ends the game', async () => {
    for (let i = 0; i < 5; i++) {
      const { g, m } = await couple([`G${i}`, `M${i}`]);
      const s = await startCasa(g, MON);
      for (const r of [0, 1]) {
        await pickCasa(g, { sessionId: s.id, round: r, choice: 0 }, MON);
        await pickCasa(m, { sessionId: s.id, round: r, choice: 0 }, MON);
      }
      await Promise.all([
        pickCasa(g, { sessionId: s.id, round: 2, choice: 0 }, MON),
        pickCasa(m, { sessionId: s.id, round: 2, choice: 1 }, MON),
      ]);
      expect((await getCasa(g))!.finished).toBe(true);
    }
  });

  it("another couple's game is not found", async () => {
    const a = await couple();
    const b = await couple(['Sara', 'Luca']);
    const s = await startCasa(a.g, MON);
    await expect(
      pickCasa(b.g, { sessionId: s.id, round: 0, choice: 0 }, MON),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(await getCasa(b.g)).toBeNull();
  });
});
