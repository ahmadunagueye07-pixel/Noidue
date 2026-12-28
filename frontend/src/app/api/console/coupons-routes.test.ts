import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { fromBrowser, OWNER, signedInOwner } from '@/test-utils/noidue-console';
import { VIEW_COOKIE } from '@/lib/admin/cookies';
import { PATCH as switchOne } from './codes/[code]/route';
import { POST as newCodes } from './codes/route';
import { PATCH as edit } from './coupons/[code]/route';
import { POST as create } from './coupons/route';

beforeEach(() => {
  vi.stubEnv('NOIDUE_ADMIN_EMAILS', OWNER);
  vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
});
afterEach(() => vi.unstubAllEnvs());

const params = (code: string) => ({ params: Promise.resolve({ code }) });
const errorOf = async (res: Response) => [
  res.status,
  ((await res.json()) as { error?: string }).error,
];
const actions = async () =>
  (await testDb.adminAction.findMany({ orderBy: { createdAt: 'asc' } }))
    .filter((a) => a.action.startsWith('console.co'))
    .map((a) => [a.action, a.targetId]);

const AMORE = {
  code: 'amore20',
  percent: 20,
  plan: 'MONTHLY',
  months: 3,
  days: 30,
  maxUses: 500,
};

describeDb('coupons, from the page', () => {
  const production = (token: string) => ({ token, cookies: { [VIEW_COOKIE]: 'production' } });
  const send = (body: unknown, browser: Parameters<typeof fromBrowser>[3]) =>
    create(fromBrowser('POST', '/api/console/coupons', body, browser));

  it('created in capitals, edited, and every gesture leaves a trace', async () => {
    const { token } = await signedInOwner();
    expect((await send(AMORE, production(token))).status).toBe(201);
    expect(await errorOf(await send(AMORE, production(token)))).toEqual([409, 'CODE_TAKEN']);
    const patch = (body: unknown, code = 'AMORE20') =>
      edit(
        fromBrowser('PATCH', `/api/console/coupons/${code}`, body, production(token)),
        params(code),
      );
    expect((await patch({ percent: 30, maxUses: null })).status).toBe(200);
    expect((await patch({ active: false })).status).toBe(200);
    expect(await testDb.coupon.findFirst()).toMatchObject({
      code: 'AMORE20',
      percent: 30,
      maxUses: null,
      active: false,
    });
    expect(await errorOf(await patch({}))).toEqual([400, 'INVALID_INPUT']);
    expect(await errorOf(await patch({ code: 'ALTRO' }))).toEqual([400, 'INVALID_INPUT']);
    expect(await errorOf(await patch({ percent: 30 }, 'NESSUNO'))).toEqual([404, 'NOT_FOUND']);
    expect(await actions()).toEqual([
      ['console.coupon.create', 'AMORE20'],
      ['console.coupon.update', 'AMORE20'],
      ['console.coupon.update', 'AMORE20'],
    ]);
  });

  it('refuses what is out of bounds', async () => {
    const { token } = await signedInOwner();
    for (const wrong of [
      { code: 'AMO' },
      { code: 'A'.repeat(17) },
      { code: 'AMORE 20' },
      { code: 'È-VERO' },
      { percent: 4 },
      { percent: 91 },
      { percent: 12.5 },
      { plan: 'WEEKLY' },
      { months: 2 },
      { days: 0 },
      { days: 400 },
      { maxUses: 0 },
      { maxUses: undefined },
    ])
      expect(
        (await send({ ...AMORE, ...wrong }, production(token))).status,
        JSON.stringify(wrong),
      ).toBe(400);
    for (const right of [
      { code: 'AMOR' },
      { code: 'A'.repeat(16) },
      { code: 'CINQUE', percent: 5 },
      { code: 'NOVANTA', percent: 90 },
    ])
      expect((await send({ ...AMORE, ...right }, production(token))).status).toBe(201);
  });

  it('not in the beta, and never without being signed in', async () => {
    const { token } = await signedInOwner();
    expect(await errorOf(await send(AMORE, { token }))).toEqual([409, 'WRONG_STAGE']);
    expect(await errorOf(await send(AMORE, {}))).toEqual([401, 'SIGNED_OUT']);
    // On a real server the view of the browser changes nothing.
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('NOIDUE_STAGE', 'beta');
    expect(await errorOf(await send(AMORE, production(token)))).toEqual([409, 'WRONG_STAGE']);
    expect(await testDb.coupon.count()).toBe(0);
  });
});

describeDb('Premium codes, from the page', () => {
  const send = (body: unknown, browser: Parameters<typeof fromBrowser>[3]) =>
    newCodes(fromBrowser('POST', '/api/console/codes', body, browser));

  it('five codes of three months, one switched off and on again', async () => {
    const { token } = await signedInOwner();
    const res = await send({ count: 5, months: 3 }, { token });
    expect(res.status).toBe(201);
    const { codes } = (await res.json()) as { codes: string[] };
    expect(codes).toHaveLength(5);
    const code = codes[0]!;
    const flip = (body: unknown, which = code) =>
      switchOne(
        fromBrowser('PATCH', `/api/console/codes/${which}`, body, { token }),
        params(which),
      );
    const off = async () =>
      (await testDb.premiumCode.findUniqueOrThrow({ where: { code } })).offAt !== null;
    expect((await flip({ on: false })).status).toBe(200);
    expect(await off()).toBe(true);
    expect((await flip({ on: true })).status).toBe(200);
    expect(await off()).toBe(false);
    expect(await errorOf(await flip({ on: 'no' }))).toEqual([400, 'INVALID_INPUT']);
    expect(await errorOf(await flip({ on: false }, 'ND-BETA-ZZZZ'))).toEqual([404, 'NOT_FOUND']);
    expect(await actions()).toEqual([
      ['console.codes.create', null],
      ['console.code.off', code],
      ['console.code.on', code],
    ]);
  });

  it('only the numbers of the page, only in the beta, only signed in', async () => {
    const { token } = await signedInOwner();
    for (const wrong of [{ count: 2, months: 3 }, { count: 5, months: 12 }, { count: 5 }, {}])
      expect((await send(wrong, { token })).status).toBe(400);
    const production = { token, cookies: { [VIEW_COOKIE]: 'production' } };
    expect(await errorOf(await send({ count: 1, months: 1 }, production))).toEqual([
      409,
      'WRONG_STAGE',
    ]);
    expect(await errorOf(await send({ count: 1, months: 1 }, {}))).toEqual([401, 'SIGNED_OUT']);
    expect(await testDb.premiumCode.count()).toBe(0);
  });
});
