import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, joinCouple } from './couple';
import { journeyThemeOn, markJourneyStep } from './journey';
import { saveOnboardingProjects } from './projects';
import { buildToday } from './ritual';

// 12 Dec 2026, Rome is UTC+1.
const at = (day: string, time = '19:47') => new Date(`${day}T${time}:00Z`);
const D12 = at('2026-12-12');

async function couple(names = ['Giulia', 'Marco']): Promise<{ g: string; m: string; id: string }> {
  const [g, m] = [await makeUser(names[0]!), await makeUser(names[1]!)];
  const c = await createCouple(g, D12);
  await joinCouple(m, c.inviteCode, D12);
  return { g, m, id: c.id };
}

describeDb('il vostro percorso', () => {
  it('the first week is Comunicazione, the same for both, starting today', async () => {
    const { g, m } = await couple();
    const [jg, jm] = [(await buildToday(g, D12)).journey, (await buildToday(m, D12)).journey];
    expect(jg).toEqual(jm);
    expect(jg).toMatchObject({
      theme: 'COMUNICAZIONE',
      title: 'Comunicazione',
      startDay: '2026-12-12',
      dayIndex: 0,
      doneDays: [],
      phrase: null,
    });
    expect(jg.steps).toHaveLength(7);
    expect(jg.next.startDay).toBe('2026-12-19');
    expect(await testDb.journey.count()).toBe(1);
  });

  it('two phones opening Oggi at once start one journey only', async () => {
    const { g, m } = await couple();
    await Promise.all([buildToday(g, D12), buildToday(m, D12), buildToday(g, D12)]);
    expect(await testDb.journey.count()).toBe(1);
  });

  it('one tap marks the evening for both; again is harmless; the partner is told once', async () => {
    const { g, m } = await couple();
    await buildToday(g, D12);
    const a = await markJourneyStep(g, {}, D12);
    const b = await markJourneyStep(m, {}, D12);
    await markJourneyStep(g, {}, D12);
    expect(a.doneDays).toEqual([0]);
    expect(b.doneDays).toEqual([0]);
    expect((await buildToday(m, D12)).journey.doneDays).toEqual([0]);
    const pushes = await testDb.pushJob.findMany({ where: { kind: 'journey_step' } });
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ userId: m, title: 'Giulia ha segnato la tappa di stasera' });
  });

  it('concurrent taps add the evening once', async () => {
    const { g, m } = await couple();
    await buildToday(g, D12);
    await Promise.all([markJourneyStep(g, {}, D12), markJourneyStep(m, {}, D12)]);
    expect((await buildToday(g, D12)).journey.doneDays).toEqual([0]);
  });

  it('day 3 of 7, with a missed evening; only tonight can be marked', async () => {
    const { g } = await couple();
    await markJourneyStep(g, {}, D12);
    const j = await markJourneyStep(g, {}, at('2026-12-14'));
    expect(j).toMatchObject({ dayIndex: 2, doneDays: [0, 2] });
  });

  it('the phrase is kept on the last evening only, trimmed and bounded', async () => {
    const { g, m } = await couple();
    await buildToday(g, D12);
    await expect(markJourneyStep(g, { phrase: 'troppo presto' }, D12)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    const last = at('2026-12-18');
    await expect(markJourneyStep(g, { phrase: 'x'.repeat(201) }, last)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    const j = await markJourneyStep(
      g,
      { phrase: '  Mi è piaciuto quando mi hai aspettata.  ' },
      last,
    );
    expect(j).toMatchObject({
      dayIndex: 6,
      doneDays: [6],
      phrase: 'Mi è piaciuto quando mi hai aspettata.',
    });
    // A late tap from the partner's stale screen never replaces the kept sentence.
    expect((await markJourneyStep(m, { phrase: "Un'altra frase" }, last)).phrase).toBe(
      'Mi è piaciuto quando mi hai aspettata.',
    );
  });

  it('after seven days the next journey starts, chosen from the projects', async () => {
    const { g } = await couple();
    await saveOnboardingProjects(g, [{ type: 'CASA', title: 'Casa' }], [], D12);
    const first = (await buildToday(g, D12)).journey;
    expect(first.next).toEqual({ title: 'Casa nostra', startDay: '2026-12-19', fromProject: true });
    const later = (await buildToday(g, at('2026-12-21'))).journey;
    expect(later).toMatchObject({
      theme: 'CASA',
      startDay: '2026-12-21',
      dayIndex: 0,
      doneDays: [],
    });
    expect(later.next.title).not.toBe('Casa nostra');
  });

  it('a theme that comes back brings other evenings', async () => {
    const { g, id } = await couple();
    await testDb.journey.createMany({
      data: [
        { coupleId: id, theme: 'COMUNICAZIONE', startDay: '2026-11-21' },
        { coupleId: id, theme: 'GRATITUDINE', startDay: '2026-11-28' },
        { coupleId: id, theme: 'TEMPO_PER_NOI', startDay: '2026-12-05' },
      ],
    });
    const again = (await buildToday(g, D12)).journey;
    expect(again.theme).toBe('COMUNICAZIONE');
    expect(again.steps[0]!.t).toBe('Tre minuti a testa');
    // The same all week long, whatever is marked on the way.
    const marked = await markJourneyStep(g, {}, at('2026-12-13'));
    expect(marked.steps).toEqual(again.steps);
  });

  it('the theme of the week can be read without starting a journey', async () => {
    const { id } = await couple();
    expect(await journeyThemeOn(id, '2026-12-12')).toBe('COMUNICAZIONE');
    await testDb.journey.create({
      data: { coupleId: id, theme: 'CASA', startDay: '2026-12-12' },
    });
    expect(await journeyThemeOn(id, '2026-12-18')).toBe('CASA');
    // The week is over and nobody has opened the app yet: the next theme.
    expect(await journeyThemeOn(id, '2026-12-19')).toBe('COMUNICAZIONE');
    expect(await testDb.journey.count()).toBe(1);
  });

  it("another couple's journey is untouched", async () => {
    const a = await couple();
    const b = await couple(['Sara', 'Luca']);
    await markJourneyStep(a.g, {}, D12);
    expect((await buildToday(b.g, D12)).journey.doneDays).toEqual([]);
  });
});
