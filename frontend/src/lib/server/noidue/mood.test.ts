import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, joinCouple, loadCoupleContext } from './couple';
import { RitualError, buildToday, sealAnswer } from './ritual';
import { MoodDayError, TiPensoError, moodBlock, moodMoment, sendTiPenso, setMood } from './mood';

const T = new Date('2026-12-15T17:00:00Z'); // martedì 15 dicembre, 18:00 Rome

async function pair(): Promise<[string, string]> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await createCouple(g, T);
  await joinCouple(m, c.inviteCode, T);
  return [g, m];
}
const uuid = () => crypto.randomUUID();

describeDb('mood', () => {
  it('Giulia Sereno + Marco Stanco: the mockup sky, and a gentle nudge for Giulia', async () => {
    const [g, m] = await pair();
    await setMood(g, { value: 'SERENO', clientId: uuid() }, T);
    await setMood(m, { value: 'STANCO', clientId: uuid() }, T);
    const b = await moodBlock(await loadCoupleContext(g), '2026-12-15');
    expect(b.mine).toBe('SERENO');
    expect(b.partner).toBe('STANCO');
    expect(b.sky).toEqual({ testo: 'Sereno, con qualche nuvola dolce', icona: 'cloud-sun' });
    expect(b.partnerLow).toBe(true);
  });

  it('no sky until both have set a mood', async () => {
    const [g] = await pair();
    const b = await setMood(g, { value: 'FELICE', clientId: uuid() }, T);
    expect(b.sky).toBeNull();
    expect(b.partnerLow).toBe(false);
  });

  it('week runs LUN→DOM with one today and a sky on complete days', async () => {
    const [g, m] = await pair();
    await setMood(g, { value: 'SERENO', clientId: uuid() }, T);
    await setMood(m, { value: 'SERENO', clientId: uuid() }, T);
    const b = await moodBlock(await loadCoupleContext(g), '2026-12-15');
    expect(b.week.map((d) => d.label)).toEqual(['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM']);
    expect(b.week.filter((d) => d.isToday).map((d) => d.day)).toEqual(['2026-12-15']);
    expect(b.week[1]!.sky).toEqual({ testo: 'Sereno, per voi due', icona: 'sun' });
    expect(b.week[0]!.sky).toBeNull();
  });

  it('each day of the week carries both moods, seen from the caller', async () => {
    const [g, m] = await pair();
    const monday = new Date('2026-12-14T17:00:00Z');
    await setMood(g, { value: 'FELICE', clientId: uuid() }, monday);
    await setMood(m, { value: 'PIOVOSO', clientId: uuid() }, monday);
    await setMood(m, { value: 'STANCO', clientId: uuid() }, T);
    const forMarco = await moodBlock(await loadCoupleContext(m), '2026-12-15');
    expect(forMarco.week[0]).toMatchObject({
      day: '2026-12-14',
      mine: 'PIOVOSO',
      partner: 'FELICE',
      sky: { icona: 'rainbow' },
      isToday: false,
    });
    expect(forMarco.week[1]).toMatchObject({ mine: 'STANCO', partner: null, sky: null });
    expect(forMarco.week[2]).toMatchObject({ mine: null, partner: null, sky: null });
  });

  it('changing a mood updates it; a replay does not notify twice; changes within the hour are grouped', async () => {
    const [g, m] = await pair();
    const c1 = uuid();
    await setMood(g, { value: 'SERENO', clientId: c1 }, T);
    await setMood(g, { value: 'SERENO', clientId: c1 }, T);
    await setMood(g, { value: 'PIOVOSO', clientId: uuid() }, new Date(T.getTime() + 10 * 60_000));
    const b = await moodBlock(await loadCoupleContext(m), '2026-12-15');
    expect(b.partner).toBe('PIOVOSO');
    const jobs = await testDb.pushJob.findMany({ where: { kind: 'partner_mood' } });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.userId).toBe(m);
    expect(jobs[0]!.title).toBe('Giulia ha aggiornato il meteo di noi');
  });

  it('a mood counts as presence for the flame', async () => {
    const [g, m] = await pair();
    await setMood(g, { value: 'SERENO', clientId: uuid() }, T);
    expect((await buildToday(g, T)).flame).toMatchObject({ days: 0, todayDone: false });
    await setMood(m, { value: 'STANCO', clientId: uuid() }, T);
    const t = await buildToday(g, T);
    expect(t.flame).toMatchObject({ days: 1, todayDone: true, atRisk: false });
    expect(t.mood?.sky?.testo).toBe('Sereno, con qualche nuvola dolce');
  });

  it('streak grows only when both answered', async () => {
    const [g, m] = await pair();
    const evening = new Date('2026-12-15T19:47:00Z');
    await buildToday(g, evening);
    await sealAnswer(g, { day: '2026-12-15', text: 'a', clientId: uuid() }, evening);
    expect((await buildToday(g, evening)).flame?.streak).toBe(0);
    await sealAnswer(m, { day: '2026-12-15', text: 'b', clientId: uuid() }, evening);
    expect((await buildToday(g, evening)).flame).toMatchObject({ streak: 1, days: 1 });
    expect(RitualError).toBeTruthy();
  });

  it('Ti penso: queued for the partner, at most once a minute', async () => {
    const [g, m] = await pair();
    await sendTiPenso(g, T);
    await expect(sendTiPenso(g, new Date(T.getTime() + 20_000))).rejects.toBeInstanceOf(
      TiPensoError,
    );
    await sendTiPenso(g, new Date(T.getTime() + 61_000));
    const jobs = await testDb.pushJob.findMany({ where: { kind: 'ti_penso' } });
    expect(jobs.map((j) => j.userId)).toEqual([m, m]);
    expect(jobs[0]!.title).toBe('Giulia ti pensa');
  });

  it('two taps on « Ti penso » at once: one heart, not two', async () => {
    const [g] = await pair();
    const results = await Promise.allSettled([sendTiPenso(g, T), sendTiPenso(g, T)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(TiPensoError);
    expect(await testDb.pushJob.count({ where: { kind: 'ti_penso' } })).toBe(1);
  });

  it("the partner's heart shows on their evening: the last one, today only, never mine", async () => {
    const [g, m] = await pair();
    const at = (s: number) => new Date(T.getTime() + s * 1000);
    expect((await buildToday(m, T)).tiPenso).toBeNull();
    await sendTiPenso(g, T);
    await sendTiPenso(g, at(90));
    expect((await buildToday(m, at(120))).tiPenso).toBe(at(90).toISOString());
    // Mine is mine: I do not receive what I sent.
    expect((await buildToday(g, at(120))).tiPenso).toBeNull();
    // 23:59 in Rome, still today; one minute past midnight, a new day.
    expect((await buildToday(m, new Date('2026-12-15T22:59:00Z'))).tiPenso).not.toBeNull();
    expect((await buildToday(m, new Date('2026-12-15T23:01:00Z'))).tiPenso).toBeNull();
  });

  it('a heart still shows when the notification could not be sent', async () => {
    const [g, m] = await pair();
    await sendTiPenso(g, T);
    await testDb.pushJob.updateMany({ where: { userId: m }, data: { status: 'SKIPPED' } });
    expect((await buildToday(m, T)).tiPenso).toBe(T.toISOString());
  });

  it('a mood chosen offline at 23:50 and sent at 00:10 stays on the evening it was chosen', async () => {
    const [g] = await pair();
    const chosen = new Date('2026-12-15T22:50:00Z'); // 23:50 Rome
    const sent = new Date('2026-12-15T23:10:00Z'); // 00:10 Rome, the next day
    await setMood(g, { value: 'FELICE', clientId: uuid(), at: chosen.toISOString() }, sent);
    const moods = await testDb.mood.findMany({ where: { userId: g } });
    expect(moods.map((x) => x.day)).toEqual(['2026-12-15']);
    // No « Giulia si sente… » notification for yesterday's mood arriving late.
    expect(await testDb.pushJob.count({ where: { kind: 'partner_mood' } })).toBe(0);
  });

  it('a mood chosen offline and sent late never replaces the one chosen after it', async () => {
    const [g, m] = await pair();
    const at = (s: number) => new Date(T.getTime() + s * 1000);
    await setMood(g, { value: 'FELICE', clientId: uuid(), at: at(5).toISOString() }, at(6));
    // The first choice, kept on the phone, leaves with the next send.
    const b = await setMood(
      g,
      { value: 'STANCO', clientId: uuid(), at: at(0).toISOString() },
      at(31),
    );
    expect(b.mine).toBe('FELICE');
    const seen = await moodBlock(await loadCoupleContext(m), '2026-12-15');
    expect(seen.partner).toBe('FELICE');
    // A real change afterwards still counts.
    const c = await setMood(
      g,
      { value: 'SERENO', clientId: uuid(), at: at(40).toISOString() },
      at(41),
    );
    expect(c.mine).toBe('SERENO');
  });

  it('a mood older than yesterday is refused; a phone clock in the future is ignored', async () => {
    const [g] = await pair();
    const old = new Date('2026-12-13T20:00:00Z').toISOString();
    await expect(
      setMood(g, { value: 'FELICE', clientId: uuid(), at: old }, T),
    ).rejects.toBeInstanceOf(MoodDayError);
    const future = new Date(T.getTime() + 86_400_000).toISOString();
    expect(moodMoment(future, T)).toEqual(T);
    expect(moodMoment('pas une date', T)).toEqual(T);
  });
});
