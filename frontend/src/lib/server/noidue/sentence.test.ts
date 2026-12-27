import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { exportData } from './account';
import { createCouple, joinCouple, updateSettings } from './couple';
import { addDays } from './day';
import { heartOfWeek, listHearts, posterPicture, sentencePicture, weekPicture } from './hearts';
import { buildToday, sealAnswer } from './ritual';
import { sealHalf } from './sentence';
import { PROMPTS } from './sentence-content';

// Monday 28 December 2026: the week of « Quando torni a casa, io … perché tu … ».
const WEEK = '2026-12-28';
const [WEDNESDAY, SUNDAY, NEXT] = [addDays(WEEK, 2), addDays(WEEK, 6), addDays(WEEK, 7)];
/** Rome is UTC+1 in winter; the question comes at 20:30. */
const rome = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+01:00`);
const EVENING = rome(WEDNESDAY, '21:34');
const uuid = () => crypto.randomUUID();

const BEGINNING = "metto su l'acqua per la pasta";
const END = 'hai sempre qualcosa da raccontarmi';
const WHOLE = `Quando torni a casa, io ${BEGINNING}, perché tu ${END}.`;

/** Giulia opened the space, Marco joined it, two weeks before. */
async function couple(): Promise<{ g: string; m: string; id: string }> {
  const start = rome('2026-12-14', '10:00');
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await createCouple(g, start);
  await joinCouple(m, c.inviteCode, start);
  return { g, m, id: c.id };
}

const seal = (userId: string, text: string, now = EVENING, week = WEEK, clientId = uuid()) =>
  sealHalf(userId, { week, text, clientId }, now);
const sentence = async (userId: string, now = EVENING) => (await buildToday(userId, now)).sentence;
const pushes = () =>
  testDb.pushJob.findMany({
    where: { kind: { startsWith: 'sentence_' } },
    orderBy: { createdAt: 'asc' },
  });

describeDb('la frase a metà', () => {
  it('opens on Wednesday with the question of the evening, and stays until Sunday night', async () => {
    const { g } = await couple();
    for (const now of [rome(WEEK, '21:00'), rome(WEDNESDAY, '20:29')]) {
      expect(await sentence(g, now)).toBeNull();
      await expect(seal(g, BEGINNING, now)).rejects.toMatchObject({ code: 'NOT_YET' });
    }
    for (const now of [
      rome(WEDNESDAY, '20:30'),
      rome('2026-12-31', '07:00'),
      rome(SUNDAY, '23:59'),
    ])
      expect(await sentence(g, now)).toMatchObject({ week: WEEK, mine: null });
    expect(await sentence(g, rome(NEXT, '00:01'))).toBeNull();
  });

  it("follows the couple's own hour", async () => {
    const { g } = await couple();
    await updateSettings(g, { ritualTime: '21:30' }, rome(WEEK, '09:00'));
    expect(await sentence(g, rome(WEDNESDAY, '21:29'))).toBeNull();
    expect(await sentence(g, rome(WEDNESDAY, '21:30'))).not.toBeNull();
  });

  it('gives each their own first words: one begins, the other ends', async () => {
    const { g, m } = await couple();
    const nothing = { week: WEEK, mine: null, partnerSealed: false, whole: null };
    expect(await sentence(g)).toEqual({
      ...nothing,
      first: true,
      starter: 'Quando torni a casa, io',
    });
    expect(await sentence(m)).toEqual({ ...nothing, first: false, starter: 'perché tu' });
    // A week later, Marco begins.
    const later = rome(addDays(WEDNESDAY, 7), '21:00');
    expect((await sentence(m, later))!.first).toBe(true);
    expect((await sentence(g, later))!.first).toBe(false);
  });

  it('GOLDEN RULE: a half never leaves the server before the other one is sealed', async () => {
    const { g, m } = await couple();
    expect(await seal(g, 'SEGRETO-GIULIA')).toEqual({ created: true });
    expect(await sentence(g)).toMatchObject({
      mine: 'SEGRETO-GIULIA',
      partnerSealed: false,
      whole: null,
    });
    const seen = [
      await buildToday(m, EVENING),
      await heartOfWeek(m, WEEK, EVENING),
      await listHearts(m, {}, EVENING),
      await weekPicture(m, WEEK, EVENING),
      await exportData(m, EVENING),
      // Not even once the week is over.
      await heartOfWeek(m, WEEK, rome(NEXT, '09:00')),
      await exportData(m, rome(NEXT, '09:00')),
      await pushes(),
    ];
    for (const s of seen) expect(JSON.stringify(s)).not.toContain('SEGRETO');
    expect(await sentence(m)).toMatchObject({ mine: null, partnerSealed: true, whole: null });
  });

  it('both sealed: the same sentence for the two of them, with its day', async () => {
    const { g, m } = await couple();
    // The one who ends may well write first.
    await seal(m, END);
    await seal(g, `${BEGINNING}!`, rome('2027-01-01', '00:10'));
    const whole = { text: WHOLE, day: '2027-01-01' };
    const now = rome('2027-01-01', '09:00');
    expect(await sentence(g, now)).toMatchObject({ first: true, mine: BEGINNING, whole });
    expect(await sentence(m, now)).toMatchObject({ first: false, mine: END, whole });
  });

  it('both in the same second: two halves, one whole', async () => {
    const { g, m } = await couple();
    const sent = await Promise.all([seal(g, BEGINNING), seal(m, END)]);
    expect(sent).toEqual([{ created: true }, { created: true }]);
    expect((await sentence(g))!.whole!.text).toBe(WHOLE);
    expect((await pushes()).map((p) => p.kind)).toEqual(['sentence_turn', 'sentence_ready']);
  });

  it('sent again after a cut, a half counts once', async () => {
    const { g, m } = await couple();
    const mark = uuid();
    await seal(g, BEGINNING, EVENING, WEEK, mark);
    // Even days later: it must never come back as a failure.
    for (const now of [EVENING, rome(NEXT, '09:00'), rome(addDays(NEXT, 3), '09:00')])
      expect(await seal(g, BEGINNING, now, WEEK, mark)).toEqual({ created: false });
    expect(await testDb.sentenceHalf.count()).toBe(1);
    expect(await pushes()).toHaveLength(1);
    // The mark of another person is not mine to use.
    await expect(seal(m, END, EVENING, WEEK, mark)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
  });

  it('once sealed, it does not change', async () => {
    const { g } = await couple();
    await seal(g, BEGINNING);
    await expect(seal(g, 'dormo')).rejects.toMatchObject({ code: 'ALREADY_SEALED' });
    expect((await sentence(g))!.mine).toBe(BEGINNING);
  });

  it('refuses what is not one short line', async () => {
    const { g } = await couple();
    for (const text of ['', ' … ', 'due\nrighe', 'a'.repeat(47)])
      await expect(seal(g, text)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(await testDb.sentenceHalf.count()).toBe(0);
  });

  it('a half that left before midnight on Sunday still arrives on Monday, no other week does', async () => {
    const { g, m } = await couple();
    await seal(g, BEGINNING, rome(SUNDAY, '23:58'));
    await seal(m, END, rome(NEXT, '00:02'));
    expect((await heartOfWeek(g, WEEK, rome(NEXT, '09:00'))).sentence!.whole!.text).toBe(WHOLE);
    for (const [week, now] of [
      [WEEK, rome(addDays(NEXT, 1), '09:00')], // Tuesday
      [addDays(WEEK, -7), EVENING],
      [NEXT, EVENING],
      [WEDNESDAY, EVENING],
      ['2026-13-45', EVENING],
    ] as const)
      await expect(seal(g, 'tardi', now, week)).rejects.toMatchObject({ code: 'INVALID_DAY' });
  });

  it('there is no sentence of a week before the two of them', async () => {
    const [a, b] = [await makeUser('Anna'), await makeUser('Luca')];
    const c = await createCouple(a, rome(WEEK, '10:00'));
    await joinCouple(b, c.inviteCode, rome(WEEK, '10:00'));
    const last = addDays(WEEK, -7);
    await expect(seal(a, 'prima', rome(WEEK, '11:00'), last)).rejects.toMatchObject({
      code: 'INVALID_DAY',
    });
    // Theirs begins with them, even in the middle of a week.
    expect(await sentence(b)).toMatchObject({ first: false });
  });

  it('a sentence begun keeps its words and its roles, whatever the list becomes', async () => {
    const { g, m, id } = await couple();
    const other = PROMPTS[2]!;
    await testDb.sentenceHalf.create({
      data: {
        coupleId: id,
        week: WEEK,
        userId: g,
        promptId: other.id,
        first: false,
        text: 'ridi',
        clientId: uuid(),
      },
    });
    expect(await sentence(m)).toMatchObject({ first: true, starter: other.start });
    await seal(m, 'il sorriso');
    expect((await sentence(m))!.whole!.text).toBe(`${other.start} il sorriso, ${other.end} ridi.`);
  });

  it('tells the partner once in each direction, and never the words', async () => {
    const { g, m } = await couple();
    await seal(g, BEGINNING);
    await seal(m, END);
    const jobs = await pushes();
    expect(jobs.map((j) => [j.kind, j.userId])).toEqual([
      ['sentence_turn', m],
      ['sentence_ready', g],
    ]);
    expect(jobs[0]).toMatchObject({ title: 'Giulia ha scritto la sua metà' });
    expect(jobs[1]!.body).toContain('Marco');
    expect(JSON.stringify(jobs)).not.toMatch(/pasta|raccontarmi|torni a casa/);
  });

  it('is the golden hem of the heart: on both phones, in the collection and on the images', async () => {
    const { g, m } = await couple();
    await sealAnswer(
      g,
      { day: WEDNESDAY, text: 'una risposta', clientId: uuid() },
      rome(WEDNESDAY, '21:00'),
    );
    await seal(g, BEGINNING);
    const monday = rome(NEXT, '09:00');
    const hems = async (now: Date) => [
      (await heartOfWeek(g, WEEK, now)).hem,
      (await heartOfWeek(m, WEEK, now)).hem,
      (await listHearts(m, {}, now)).items.find((h) => h.week === WEEK)!.hem,
      (await weekPicture(g, WEEK, now)).weave.hem,
      (await posterPicture(g, monday)).hearts.at(-1)!.weave.hem,
    ];
    expect(await hems(EVENING)).toEqual(Array(5).fill(false));
    await seal(m, END);
    expect(await hems(EVENING)).toEqual(Array(5).fill(true));
    // Its own week only, and never the words on an image.
    expect((await listHearts(g, {}, monday)).items.map((h) => h.hem)).toEqual([false, true]);
    expect(JSON.stringify(await weekPicture(g, WEEK, monday))).not.toContain('pasta');
  });

  it('keeps the heart of its week, even when no thread went through', async () => {
    const { g, m } = await couple();
    const kept = async () =>
      (await listHearts(g, {}, rome(NEXT, '09:00'))).items.map((h) => h.week);
    await seal(g, BEGINNING);
    expect(await kept()).toEqual([NEXT]);
    await seal(m, END);
    expect(await kept()).toEqual([NEXT, WEEK]);
  });

  it('has its own image once it is whole: the two halves in order, the same from both phones', async () => {
    const { g, m } = await couple();
    await seal(m, END);
    // GOLDEN RULE: nothing to draw, for either of them, while a half is missing.
    for (const id of [g, m])
      await expect(sentencePicture(id, WEEK, EVENING)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await seal(g, BEGINNING, rome('2027-01-01', '00:10'));
    const now = rome('2027-03-01', '09:00');
    const seen = await sentencePicture(g, WEEK, now);
    expect(await sentencePicture(m, WEEK, now)).toEqual(seen);
    expect(seen).toMatchObject({
      names: ['Giulia', 'Marco'],
      week: WEEK,
      weave: { hem: true },
      prompt: { start: 'Quando torni a casa, io', end: 'perché tu' },
      halves: [BEGINNING, END],
      day: '2027-01-01',
    });
    await expect(sentencePicture(g, NEXT, now)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(sentencePicture(g, WEDNESDAY, now)).rejects.toMatchObject({ code: 'INVALID_DAY' });
  });

  it('comes back with its week; a sentence left halfway is not spoken of', async () => {
    const { g, m } = await couple();
    await seal(g, BEGINNING);
    expect((await heartOfWeek(g, WEEK, EVENING)).sentence).toEqual(await sentence(g));
    const monday = rome(NEXT, '09:00');
    expect(await heartOfWeek(g, WEEK, monday)).toMatchObject({ hem: false, sentence: null });
    await seal(m, END, rome(NEXT, '00:02'));
    for (const id of [g, m])
      expect((await heartOfWeek(id, WEEK, rome('2027-03-01', '09:00'))).sentence).toMatchObject({
        whole: { text: WHOLE },
      });
  });

  it('leaves with my memories: what I wrote, and the whole only once it is one', async () => {
    const { g, m } = await couple();
    await seal(g, BEGINNING);
    expect((await exportData(g, EVENING)).sentences).toEqual([
      { week: WEEK, mine: `Quando torni a casa, io ${BEGINNING}` },
    ]);
    expect((await exportData(m, EVENING)).sentences).toEqual([]);
    await seal(m, END);
    expect((await exportData(m, EVENING)).sentences).toEqual([
      { week: WEEK, mine: `perché tu ${END}`, whole: WHOLE },
    ]);
  });
});
