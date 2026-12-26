import { describe, expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, joinCouple } from './couple';
import { isPremium } from './game-access';
import { buildGiochi, markSfida } from './games';
import { GAMES, SFIDE, sfidaOf, weekStart } from './games-content';
import { saveOnboardingProjects } from './projects';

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
      expect(g.rule).not.toMatch(/[’!]/);
      expect(g.tags.length).toBeGreaterThan(0);
    }
    expect(GAMES.filter((g) => g.tags.includes('Torridi')).every((g) => g.premium)).toBe(true);
  });

  it('no game keeps score between the two', () => {
    for (const g of GAMES) expect(g.rule).not.toMatch(/vince|perde|punt[io]|di più sceglie/i);
  });

  it('weeks start on Monday; one challenge per week, the same for every couple', () => {
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(sfidaOf('2026-12-14')).toEqual(sfidaOf('2026-12-14'));
    expect(sfidaOf('2026-12-14')).not.toEqual(sfidaOf('2026-12-21'));
    // The list grew on 26/12/2026: the week under way kept its challenge.
    expect(sfidaOf('2026-12-21').title).toBe('Tre colazioni insieme');
  });

  it('six months of challenges, all different, each told in what it counts', () => {
    expect(new Set(SFIDE.map((s) => s.title)).size).toBe(26);
    expect(new Set(SFIDE.map((s) => s.text)).size).toBe(26);
    for (const s of SFIDE) {
      expect(s.title, s.title).toMatch(/^Tre /);
      expect(`${s.title} ${s.text}`, s.title).not.toMatch(/[’!]/);
      if (/cen[ae]|sere|buonanotte|giornate/i.test(s.title)) expect(s.unit, s.title).toBe('SERA');
      if (/colazion/i.test(s.title)) expect(s.unit, s.title).toBe('MATTINA');
    }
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
      partite: [],
      ultime: {},
    });
    expect(v.games.find((x) => x.id === 'desideri')!.rule).toBeNull();
    expect(v.games.find((x) => x.id === 'quanto')!.rule).toContain('Dieci domande');
    expect(v.sfida).toMatchObject({ week: '2026-12-14', days: [], target: 3 });
    expect(['SERA', 'MATTINA', 'GIORNO']).toContain(v.sfida.unit);
  });

  it('the trial opens the Premium rules', async () => {
    const { g, id } = await couple();
    await testDb.couple.update({
      where: { id },
      data: { trialEndsAt: new Date(MON.getTime() + 7 * 86_400_000) },
    });
    const v = await buildGiochi(g, MON);
    expect(v.premium).toBe(true);
    expect(v.games.find((x) => x.id === 'desideri')!.rule).toContain('desideri');
  });

  it('the weekly challenge: once a day, three at most, reset on Monday', async () => {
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
});
