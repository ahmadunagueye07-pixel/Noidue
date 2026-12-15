import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, joinCouple, loadCoupleContext } from './couple';
import { RitualError, buildToday, sealAnswer } from './ritual';
import { TiPensoError, moodBlock, sendTiPenso, setMood } from './mood';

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
    expect(b.week[1]!.sky).toEqual({ icona: 'sun' });
    expect(b.week[0]!.sky).toBeNull();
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
});
