import { expect, it } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { makeCouple } from '@/test-utils/noidue-couples';
import { createCoupon } from './coupons';
import { createCodes, redeemCode } from './premium-codes';
import { subscriptionsData } from './subscriptions';

const NOW = new Date('2026-12-27T20:00:00Z');
const inDays = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

describeDb('subscriptionsData', () => {
  it('nothing yet: zeros, and no past invented', async () => {
    expect(await subscriptionsData('beta', NOW)).toEqual({
      stage: 'beta',
      today: '2026-12-27',
      premium: 0,
      premiumBefore: null,
      trial: 0,
      trials: { started: 0, running: 0, ended: 0 },
      coupons: [],
      codes: [],
    });
  });

  it('couples with Premium, those trying it, and the trials of 30 days', async () => {
    await makeCouple({ start: '2026-12-01', premiumUntil: inDays(30) });
    await makeCouple({ start: '2026-10-01', premiumUntil: inDays(-1) });
    await makeCouple({ start: '2026-12-24', trialEndsAt: inDays(4) }); // running
    await makeCouple({ start: '2026-12-05', trialEndsAt: inDays(-15) }); // over
    await makeCouple({ start: '2026-12-05', trialEndsAt: inDays(-15), premiumUntil: inDays(9) });
    await makeCouple({ start: '2026-11-01', trialEndsAt: inDays(-24) }); // began 31 days ago
    await testDb.dailyCounter.createMany({
      data: [
        { day: '2026-11-27', name: 'premium', value: 1 },
        { day: '2026-11-27', name: 'couples', value: 1 },
      ],
    });
    expect(await subscriptionsData('production', NOW)).toMatchObject({
      stage: 'production',
      premium: 2,
      premiumBefore: 1,
      trial: 1,
      trials: { started: 3, running: 1, ended: 2 },
    });
  });

  it('the coupons and the codes, as the page shows them', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    const [code] = await createCodes(1, 3, NOW);
    await redeemCode(c.users[0]!, code!, NOW);
    await createCoupon(
      { code: 'AMORE20', percent: 20, plan: 'BOTH', months: 1, days: 30, maxUses: null },
      NOW,
    );
    const d = await subscriptionsData('beta', NOW);
    expect(d.premium).toBe(1);
    expect(d.codes).toMatchObject([{ code, status: 'used', premiumUntil: '2027-03-27' }]);
    expect(d.coupons).toMatchObject([{ code: 'AMORE20', status: 'on', lastDay: '2027-01-26' }]);
  });
});
