import { expect, it } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { makeCouple } from '@/test-utils/noidue-couples';
import { isPremium } from '../game-access';
import { createCodes, listCodes, redeemCode, switchCode } from './premium-codes';

const NOW = new Date('2026-12-27T20:00:00Z');
const DAY = 24 * 60 * 60_000;
const inDays = (n: number) => new Date(NOW.getTime() + n * DAY);
const codeOf = async (p: Promise<unknown>) =>
  p.then(
    () => null,
    (err: { code?: string }) => err.code,
  );
const oneCode = async (months: 1 | 3 | 6 = 3, now = NOW) => (await createCodes(1, months, now))[0]!;
const premiumUntil = async (coupleId: string) =>
  (
    await testDb.couple.findUniqueOrThrow({ where: { id: coupleId } })
  ).premiumUntil?.toISOString() ?? null;

describeDb('createCodes', () => {
  it('as many as asked, all different, easy to read aloud', async () => {
    const made = await createCodes(10, 6, NOW);
    const codes = await listCodes(NOW);
    expect(codes.map((c) => c.code)).toEqual(made.sort());
    expect(new Set(codes.map((c) => c.code)).size).toBe(10);
    for (const c of codes) {
      expect(c.code).toMatch(/^ND-BETA-[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{4}$/);
      expect(c).toMatchObject({
        months: 6,
        lastDay: '2027-01-10',
        status: 'new',
        premiumUntil: null,
      });
    }
  });

  it('only the last batch is « new », and not for long', async () => {
    await createCodes(1, 1, NOW);
    await createCodes(5, 1, new Date(NOW.getTime() + 60_000));
    const status = async (at: Date) => (await listCodes(at)).map((c) => c.status);
    expect(await status(new Date(NOW.getTime() + 2 * 60_000))).toEqual([
      ...Array.from({ length: 5 }, () => 'new'),
      'available',
    ]);
    expect(new Set(await status(new Date(NOW.getTime() + 2 * 60 * 60_000)))).toEqual(
      new Set(['available']),
    );
    expect(new Set(await status(inDays(15)))).toEqual(new Set(['expired']));
  });
});

describeDb('redeemCode', () => {
  it('opens Premium for the two, to the end of the last day in Rome', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const code = await oneCode(3);
    const r = await redeemCode(c.users[1]!, code, NOW);
    expect(r).toEqual({ premiumUntil: '2027-03-27' });
    expect(await premiumUntil(c.id)).toBe('2027-03-27T22:59:59.999Z');
    const couple = await testDb.couple.findUniqueOrThrow({ where: { id: c.id } });
    expect(isPremium(couple, inDays(60))).toBe(true);
    expect((await listCodes(NOW))[0]).toMatchObject({ status: 'used', premiumUntil: '2027-03-27' });
    // The administration knows that it served, not to whom.
    const row = JSON.stringify(await testDb.premiumCode.findFirst());
    for (const id of [c.id, ...c.users]) expect(row).not.toContain(id);
  });

  it('typed by hand: small letters, spaces, no dashes', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    for (const typed of [
      (s: string) => ` ${s.toLowerCase()} `,
      (s: string) => s.replaceAll('-', ' '),
      (s: string) => s.replaceAll('-', ''),
      (s: string) => s.replaceAll('-', '–'),
    ])
      expect(await codeOf(redeemCode(c.users[0]!, typed(await oneCode()), NOW))).toBe(null);
  });

  it('31 August + 6 months is the last day of February', async () => {
    const august = new Date('2026-08-31T10:00:00Z');
    const c = await makeCouple({ start: '2026-08-20' });
    const { premiumUntil: until } = await redeemCode(c.users[0]!, await oneCode(6, august), august);
    expect([until, await premiumUntil(c.id)]).toEqual(['2027-02-28', '2027-02-28T22:59:59.999Z']);
  });

  it('Premium or a trial already there: the months come after, nothing is lost', async () => {
    const premium = await makeCouple({
      start: '2026-12-20',
      premiumUntil: new Date('2027-02-28T22:59:59.999Z'),
    });
    await redeemCode(premium.users[0]!, await oneCode(1), NOW);
    expect(await premiumUntil(premium.id)).toBe('2027-03-28T21:59:59.999Z');
    const trial = await makeCouple({ start: '2026-12-25', trialEndsAt: inDays(5) });
    await redeemCode(trial.users[0]!, await oneCode(1), NOW);
    expect(await premiumUntil(trial.id)).toBe('2027-02-01T22:59:59.999Z');
    const past = await makeCouple({ start: '2026-10-01', premiumUntil: inDays(-10) });
    await redeemCode(past.users[0]!, await oneCode(1), NOW);
    expect(await premiumUntil(past.id)).toBe('2027-01-27T22:59:59.999Z');
  });

  it('the two type the same code at the same moment: it counts once, both hear the day', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const code = await oneCode(1);
    const answers = await Promise.all(c.users.map((u) => redeemCode(u, code, NOW)));
    expect(answers.map((a) => a.premiumUntil)).toEqual(['2027-01-27', '2027-01-27']);
    expect(await premiumUntil(c.id)).toBe('2027-01-27T22:59:59.999Z');
  });

  it('typed again while it still runs, by either of them: the same day, no month more', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const code = await oneCode(1);
    await redeemCode(c.users[0]!, code, NOW);
    for (const u of c.users)
      expect(await redeemCode(u, code, inDays(20))).toEqual({ premiumUntil: '2027-01-27' });
    expect(await premiumUntil(c.id)).toBe('2027-01-27T22:59:59.999Z');
    // Once it is over, or when another code has moved the day: a used code.
    expect(await codeOf(redeemCode(c.users[1]!, code, inDays(40)))).toBe('CODE_USED');
    await redeemCode(c.users[0]!, await oneCode(1), NOW);
    expect(await codeOf(redeemCode(c.users[0]!, code, NOW))).toBe('CODE_USED');
  });

  it('a code used by others opens nothing', async () => {
    const [mine, theirs] = [
      await makeCouple({ start: '2026-12-20' }),
      await makeCouple({ start: '2026-12-20' }),
    ];
    const code = await oneCode(1);
    await redeemCode(theirs.users[0]!, code, NOW);
    expect(await codeOf(redeemCode(mine.users[0]!, code, NOW))).toBe('CODE_USED');
    expect(await premiumUntil(mine.id)).toBe(null);
  });

  it('two different codes at the same moment: both count', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const codes = [await oneCode(1), await oneCode(1)];
    await Promise.all(c.users.map((u, i) => redeemCode(u, codes[i]!, NOW)));
    expect(await premiumUntil(c.id)).toBe('2027-02-27T22:59:59.999Z');
  });

  it('says why a code does not work, and leaves it as it was', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const me = c.users[0]!;
    expect(await codeOf(redeemCode(me, 'ND-BETA-ZZZZ', NOW))).toBe('CODE_UNKNOWN');
    expect(await codeOf(redeemCode(me, 'ciao', NOW))).toBe('CODE_UNKNOWN');
    const code = await oneCode();
    await switchCode(code, false, NOW);
    expect(await codeOf(redeemCode(me, code, NOW))).toBe('CODE_OFF');
    await switchCode(code, true, NOW);
    expect(await codeOf(redeemCode(me, code, inDays(15)))).toBe('CODE_EXPIRED');
    expect(await codeOf(redeemCode(await makeUser('Sola'), code, NOW))).toBe('NO_COUPLE');
    const closed = await makeCouple({ start: '2026-12-01', closedAt: NOW });
    expect(await codeOf(redeemCode(closed.users[0]!, code, NOW))).toBe('COUPLE_CLOSED');
    expect(await premiumUntil(c.id)).toBe(null);
    // The last evening still counts, whole.
    expect(await codeOf(redeemCode(me, code, new Date('2027-01-10T22:59:00Z')))).toBe(null);
  });
});

describeDb('switchCode', () => {
  it('a used code cannot be taken back; an unknown one is not found', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const code = await oneCode();
    await redeemCode(c.users[0]!, code, NOW);
    expect(await codeOf(switchCode(code, false, NOW))).toBe('CODE_USED');
    expect(await codeOf(switchCode('ND-BETA-ZZZZ', false, NOW))).toBe('NOT_FOUND');
  });
});
