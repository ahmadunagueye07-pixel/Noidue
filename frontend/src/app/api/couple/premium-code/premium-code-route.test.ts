import { beforeEach, expect, it } from 'vitest';
import { asUser } from '@/test-utils/noidue-auth';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { makeCouple } from '@/test-utils/noidue-couples';
import { createCodes } from '@/lib/server/noidue/admin/premium-codes';
import { addMonths, coupleDay } from '@/lib/server/noidue/day';
import { GET as games } from '../games/route';
import { POST } from './route';

let ip = 0;
beforeEach(() => {
  ip++;
});
const type = async (userId: string | null, code: unknown, from = `10.2.0.${ip}`) => {
  const req = asUser(userId, 'POST', '/api/couple/premium-code', { code });
  req.headers.set('x-forwarded-for', from);
  const res = await POST(req);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

describeDb('POST /api/couple/premium-code: « Hai un codice? »', () => {
  it('opens Premium for the two, and both phones know its last day', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const [code] = await createCodes(1, 3);
    const until = addMonths(coupleDay(new Date(), 'Europe/Rome'), 3);
    expect(await type(c.users[0]!, code)).toEqual({ status: 200, body: { premiumUntil: until } });
    // My partner types it too: the same good news.
    expect(await type(c.users[1]!, code)).toEqual({ status: 200, body: { premiumUntil: until } });
    for (const who of c.users) {
      const res = await games(asUser(who, 'GET', '/api/couple/games'));
      const view = (await res.json()) as { premium: boolean; premiumUntil: string };
      expect([view.premium, view.premiumUntil]).toEqual([true, until]);
    }
  });

  it('each refusal has its own word', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const me = c.users[0]!;
    const [used, off, old] = await createCodes(3, 1);
    await testDb.premiumCode.update({ where: { code: used! }, data: { usedAt: new Date() } });
    await testDb.premiumCode.update({ where: { code: off! }, data: { offAt: new Date() } });
    await testDb.premiumCode.update({ where: { code: old! }, data: { lastDay: '2020-01-01' } });
    expect(await type(me, used)).toEqual({ status: 409, body: { error: 'CODE_USED' } });
    expect(await type(me, off)).toEqual({ status: 409, body: { error: 'CODE_OFF' } });
    expect(await type(me, old)).toEqual({ status: 410, body: { error: 'CODE_EXPIRED' } });
    expect(await type(me, 'ND-BETA-ZZZZ')).toEqual({
      status: 404,
      body: { error: 'CODE_UNKNOWN' },
    });
    expect((await type(me, 'x'.repeat(200))).status).toBe(400);
    expect((await type(me, 12)).status).toBe(400);
    expect((await type(null, used)).status).toBe(401);
  });

  it('guessing stops at the tenth try, whatever the address', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const me = c.users[0]!;
    const answers: number[] = [];
    for (let i = 0; i < 11; i++)
      answers.push((await type(me, 'ND-BETA-ZZZZ', `10.3.0.${i}`)).status);
    expect(answers).toEqual([...Array.from({ length: 10 }, () => 404), 429]);
    // The right one does not pass either, until the quarter of an hour is over.
    const [code] = await createCodes(1, 1);
    expect((await type(me, code)).status).toBe(429);
    // And the partner, who did not try, still can.
    expect((await type(c.users[1]!, code)).status).toBe(200);
  });
});
