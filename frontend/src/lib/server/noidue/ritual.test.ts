import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { createCouple, joinCouple } from './couple';
import { RitualError, buildToday, ensureQuestion, listArchive, sealAnswer } from './ritual';
import { getProjectQuestion, getQuestions } from './content';
import { addProject, updateProject } from './projects';

// 12 Dec 2026, Rome is UTC+1.
const MORNING = new Date('2026-12-12T09:00:00Z'); // 10:00
const EVENING = new Date('2026-12-12T19:47:00Z'); // 20:47
const NEXT_EVENING = new Date('2026-12-13T19:47:00Z');

async function couple(): Promise<{ g: string; m: string; id: string }> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await createCouple(g, MORNING);
  await joinCouple(m, c.inviteCode, MORNING);
  return { g, m, id: c.id };
}

const uuid = () => crypto.randomUUID();

describeDb('ritual', () => {
  it('in the morning the question is not there yet and answering is refused', async () => {
    const { g } = await couple();
    const t = await buildToday(g, MORNING);
    expect(t.phase).toBe('MORNING');
    expect(t.question).toBeNull();
    await expect(
      sealAnswer(g, { day: '2026-12-12', text: 'presto', clientId: uuid() }, MORNING),
    ).rejects.toMatchObject({ code: 'NOT_YET' });
  });

  it('the same question for both partners, numbered from 1', async () => {
    const { g, m } = await couple();
    const tg = await buildToday(g, EVENING);
    const tm = await buildToday(m, EVENING);
    expect(tg.phase).toBe('EVENING');
    expect(tg.question).toEqual(tm.question);
    expect(tg.question?.numero).toBe(1);
    expect(tg.question?.testo).toBe(getQuestions()[0]!.testo);
    expect(tg.couple.daysTogether).toBe(1);
  });

  it('GOLDEN RULE: the partner answer never leaves the server before mine is sealed', async () => {
    const { g, m } = await couple();
    await buildToday(g, EVENING);
    await sealAnswer(
      m,
      { day: '2026-12-12', text: 'SEGRETO-MARCO lungo lungo', clientId: uuid() },
      EVENING,
    );
    const before = await buildToday(g, EVENING);
    const raw = JSON.stringify(before);
    expect(raw).not.toContain('SEGRETO-MARCO');
    expect(before.partner).toEqual({ firstName: 'Marco', hasAnswered: true });
    expect(Object.keys(before.partner)).not.toContain('text');

    const after = await sealAnswer(
      g,
      { day: '2026-12-12', text: 'La mia', clientId: uuid() },
      EVENING,
    );
    expect(after.today.partner.text).toBe('SEGRETO-MARCO lungo lungo');
    const seenByMarco = await buildToday(m, EVENING);
    expect(seenByMarco.partner.text).toBe('La mia');
    expect(seenByMarco.mine?.text).toBe('SEGRETO-MARCO lungo lungo');
  });

  it('this week lights up, and one more evening counts, once both have answered', async () => {
    const { g, m } = await couple();
    await buildToday(g, EVENING);
    await sealAnswer(g, { day: '2026-12-12', text: 'una', clientId: uuid() }, EVENING);
    const alone = await buildToday(g, EVENING);
    expect(alone.couple.evenings).toBe(0);
    expect(alone.week.map((w) => w.day)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ]);
    expect(alone.week.some((w) => w.both)).toBe(false);

    const open = await sealAnswer(m, { day: '2026-12-12', text: 'due', clientId: uuid() }, EVENING);
    expect(open.today.couple.evenings).toBe(1);
    expect(open.today.week.filter((w) => w.both).map((w) => w.day)).toEqual(['2026-12-12']);
    expect((await buildToday(g, NEXT_EVENING)).couple.evenings).toBe(1);
  });

  it('each phone knows whose thread has crossed, and last week heart on Monday', async () => {
    const { g, m } = await couple();
    await buildToday(g, EVENING);
    await sealAnswer(m, { day: '2026-12-12', text: 'una', clientId: uuid() }, EVENING);
    const saturday = (t: Awaited<ReturnType<typeof buildToday>>) => t.week[5];
    const evening = { day: '2026-12-12', both: false };
    expect(saturday(await buildToday(g, EVENING))).toEqual({
      ...evening,
      mine: false,
      partner: true,
    });
    const seenByMarco = await buildToday(m, EVENING);
    expect(saturday(seenByMarco)).toEqual({ ...evening, mine: true, partner: false });
    expect(seenByMarco.lastHeart).toBeNull();

    const monday = new Date('2026-12-14T09:00:00Z');
    expect((await buildToday(g, monday)).lastHeart).toBe('2026-12-07');
    expect((await buildToday(m, monday)).lastHeart).toBe('2026-12-07');
    expect((await buildToday(m, new Date('2026-12-21T09:00:00Z'))).lastHeart).toBeNull();
  });

  it('a replayed clientId is a no-op; a second answer is refused', async () => {
    const { g } = await couple();
    await buildToday(g, EVENING);
    const clientId = uuid();
    const a = await sealAnswer(g, { day: '2026-12-12', text: 'una', clientId }, EVENING);
    const b = await sealAnswer(g, { day: '2026-12-12', text: 'una', clientId }, EVENING);
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(await testDb.answer.count()).toBe(1);
    await expect(
      sealAnswer(g, { day: '2026-12-12', text: 'due', clientId: uuid() }, EVENING),
    ).rejects.toMatchObject({ code: 'ALREADY_SEALED' });
  });

  it('an answer already saved and resent days later is recognised, never « lost »', async () => {
    const { g } = await couple();
    await buildToday(g, EVENING);
    const clientId = uuid();
    await sealAnswer(g, { day: '2026-12-12', text: 'salvata', clientId }, EVENING);
    const threeDaysLater = new Date('2026-12-15T19:00:00Z');
    const again = await sealAnswer(
      g,
      { day: '2026-12-12', text: 'salvata', clientId },
      threeDaysLater,
    );
    expect(again.created).toBe(false);
    expect(await testDb.answer.count()).toBe(1);
  });

  it('rejects blank text and days other than today or yesterday', async () => {
    const { g } = await couple();
    await buildToday(g, EVENING);
    await expect(
      sealAnswer(g, { day: '2026-12-12', text: '   ', clientId: uuid() }, EVENING),
    ).rejects.toBeInstanceOf(RitualError);
    await expect(
      sealAnswer(g, { day: '2026-12-01', text: 'vecchia', clientId: uuid() }, EVENING),
    ).rejects.toMatchObject({ code: 'INVALID_DAY' });
  });

  it('an offline answer written before midnight seals on its own day', async () => {
    const { g } = await couple();
    await buildToday(g, EVENING);
    const lateSync = new Date('2026-12-13T07:00:00Z'); // 08:00 next morning
    const r = await sealAnswer(
      g,
      { day: '2026-12-12', text: 'dal treno', clientId: uuid() },
      lateSync,
    );
    expect(r.created).toBe(true);
    const rec = await testDb.dayRecord.findUnique({
      where: { coupleId_day: { coupleId: r.coupleId, day: '2026-12-12' } },
    });
    expect(rec?.answeredUserIds).toEqual([g]);
  });

  it('notifies the partner without the answer text', async () => {
    const { g, m } = await couple();
    await buildToday(g, EVENING);
    await sealAnswer(g, { day: '2026-12-12', text: 'TESTO-PRIVATO', clientId: uuid() }, EVENING);
    const jobs = await testDb.pushJob.findMany({ where: { kind: { not: 'partner_joined' } } });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.userId).toBe(m);
    expect(jobs[0]!.kind).toBe('partner_answered');
    expect(JSON.stringify(jobs[0])).not.toContain('TESTO-PRIVATO');
    expect(jobs[0]!.title).toBe('Giulia ha risposto');
  });

  it('the first to answer hears that both are open, never « tocca a te »', async () => {
    const { g, m } = await couple();
    await sealAnswer(g, { day: '2026-12-12', text: 'mia', clientId: uuid() }, EVENING);
    await sealAnswer(m, { day: '2026-12-12', text: 'SUA-PRIVATA', clientId: uuid() }, EVENING);
    const jobs = await testDb.pushJob.findMany({
      where: { kind: { in: ['partner_answered', 'answers_open'] } },
      orderBy: { createdAt: 'asc' },
    });
    expect(jobs.map((j) => [j.userId, j.kind])).toEqual([
      [m, 'partner_answered'],
      [g, 'answers_open'],
    ]);
    expect(jobs[1]!.body).not.toMatch(/tocca a te/i);
    expect(JSON.stringify(jobs)).not.toContain('SUA-PRIVATA');
  });

  it('never repeats a question until the catalogue is used up, then starts again', async () => {
    const { g } = await couple();
    const seen: string[] = [];
    const n = getQuestions().length;
    for (let i = 0; i <= n; i++) {
      const t = await buildToday(g, new Date(EVENING.getTime() + i * 86_400_000));
      seen.push(t.question!.testo);
      expect(t.question!.numero).toBe(i + 1);
    }
    expect(new Set(seen.slice(0, n)).size).toBe(n);
    // The second year begins with a question from at least half a year ago.
    expect(seen.indexOf(seen[n]!)).toBeLessThan(n / 2);
    // One evening per question of the catalogue (360+): about 5 s alone,
    // more while other test files run.
  }, 60_000);

  it('archive shows both answers only for days both answered, and filters by tema', async () => {
    const { g, m } = await couple();
    await buildToday(g, EVENING);
    await sealAnswer(m, { day: '2026-12-12', text: 'solo-marco', clientId: uuid() }, EVENING);
    await buildToday(g, NEXT_EVENING);
    await sealAnswer(g, { day: '2026-12-13', text: 'g2', clientId: uuid() }, NEXT_EVENING);
    await sealAnswer(m, { day: '2026-12-13', text: 'm2', clientId: uuid() }, NEXT_EVENING);
    const later = new Date('2026-12-14T19:47:00Z');
    const all = await listArchive(g, {}, later);
    expect(all.items.map((i) => i.day)).toEqual(['2026-12-13', '2026-12-12']);
    expect(all.items[0]).toMatchObject({ mine: 'g2', partner: 'm2' });
    expect(JSON.stringify(all)).not.toContain('solo-marco');
    const tema = all.items[0]!.tema;
    const filtered = await listArchive(g, { tema }, later);
    expect(filtered.items.every((i) => i.tema === tema)).toBe(true);
  });

  it('today is not in the archive yet', async () => {
    const { g } = await couple();
    await buildToday(g, EVENING);
    expect((await listArchive(g, {}, EVENING)).items).toEqual([]);
  });

  it('« Ne parliamo »: tonight’s question is about the project, once; then the usual rotation', async () => {
    const { g, m } = await couple();
    const p = await addProject(g, { type: 'BEBE', title: 'Bebè' });
    await updateProject(m, p.id, { discuss: true });
    const tonight = await buildToday(g, EVENING);
    expect(tonight.question?.testo).toBe(getProjectQuestion('BEBE').testo);
    expect(tonight.question?.tema).toBe('Progetti');
    expect((await testDb.lifeProject.findUniqueOrThrow({ where: { id: p.id } })).discuss).toBe(
      false,
    );
    const next = await buildToday(g, NEXT_EVENING);
    expect(next.question?.testo).toBe(getQuestions()[0]!.testo);
  });

  it('the evening task gives the couple the same question as their phones', async () => {
    const { g, m, id } = await couple();
    await ensureQuestion(id, '2026-12-12');
    const asked = await testDb.dailyQuestion.findMany();
    expect(asked).toHaveLength(1);
    const [a, b] = await Promise.all([buildToday(g, EVENING), buildToday(m, EVENING)]);
    expect(a.question).toEqual(b.question);
    expect(a.question!.testo).toBe(getQuestions()[0]!.testo);
    expect(await testDb.dailyQuestion.count()).toBe(1);
  });

  it('the daily rotation never picks a project question', () => {
    expect(getQuestions().some((q) => q.id.startsWith('progetto-'))).toBe(false);
    expect(getProjectQuestion('NUOVA_VITA').id).toBe('progetto-nuova-vita');
  });
});
