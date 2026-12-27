import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server/leader-lease', () => ({
  withLease: vi.fn(async (_r: unknown, _n: string, _t: number, fn: () => Promise<void>) => fn()),
}));
vi.mock('@/lib/server/redis', () => ({ redis: null }));
vi.mock('@/lib/server/prisma', () => ({ prisma: {} }));
const runRitualTick = vi.fn(async () => ({ ritual: 2, reminder: 0 }));
const runMorningTick = vi.fn(async () => ({ morning: 1 }));
const calls: string[] = [];
const runDatesTick = vi.fn(async () => {
  calls.push('dates');
  return { dates: 7 };
});
const drainPushJobs = vi.fn(async () => {
  calls.push('push');
  return { sent: 3, failed: 0, dead: 0 };
});
const purgeOldPushJobs = vi.fn(async () => 4);
const purgeOldMarks = vi.fn(async () => 10);
const purgeExpiredUploads = vi.fn(async () => 5);
const drainStoragePurges = vi.fn(async () => {
  calls.push('files');
  return 6;
});
const refreshCounters = vi.fn(async () => {
  calls.push('counters');
});
vi.mock('@/lib/server/noidue/account', () => ({ purgeClosedCouples: vi.fn(async () => 0) }));
const beat = vi.fn(async (job: string) => {
  calls.push(`beat ${job}`);
});
const notifyAdmins = vi.fn(async () => {
  calls.push('notify');
});
vi.mock('@/lib/server/noidue/admin/counters', () => ({ refreshCounters, bump: vi.fn() }));
vi.mock('@/lib/server/noidue/admin/alerts', () => ({ noteAlert: vi.fn() }));
vi.mock('@/lib/server/noidue/admin/heartbeat', () => ({ beat, checkClocks: vi.fn() }));
vi.mock('@/lib/server/noidue/admin/notify', () => ({ notifyAdmins }));
vi.mock('@/lib/server/noidue/memories', () => ({ purgeExpiredUploads }));
vi.mock('@/lib/server/noidue/couple-dates', () => ({ runDatesTick }));
vi.mock('@/lib/server/noidue/once', () => ({ purgeOldMarks }));
vi.mock('@/lib/server/noidue/storage-purge', () => ({ drainStoragePurges }));
vi.mock('@/lib/server/noidue/push-delivery', () => ({
  runRitualTick,
  runMorningTick,
  drainPushJobs,
  purgeOldPushJobs,
}));

beforeEach(() => vi.stubEnv('CRON_SECRET', 'test-secret'));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  calls.length = 0;
});

const req = (name: string, auth?: string) =>
  new NextRequest(`http://localhost/api/cron/${name}`, {
    method: 'GET',
    headers: auth ? { authorization: auth } : {},
  });

describe('Noidue crons', () => {
  it('couple-ritual refuses calls without the cron secret', async () => {
    const { GET } = await import('./couple-ritual/route');
    expect((await GET(req('couple-ritual'))).status).toBe(401);
    expect(runRitualTick).not.toHaveBeenCalled();
  });

  it('couple-ritual runs the evening and morning ticks then drains (Vercel Cron calls GET)', async () => {
    const { GET } = await import('./couple-ritual/route');
    const res = await GET(req('couple-ritual', 'Bearer test-secret'));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      ritual: 2,
      reminder: 0,
      morning: 1,
      dates: 7,
      sent: 3,
      forgotten: 14,
      uploads: 5,
      files: 6,
    });
    expect(runMorningTick).toHaveBeenCalled();
    expect(purgeOldPushJobs).toHaveBeenCalled();
    expect(drainPushJobs).toHaveBeenCalled();
    // The eve reminders are queued before the drain, so they leave in the same
    // run; notifications go out before the (slower) file deletions, and the
    // numbers of the administration come last. The clock has struck once the
    // notifications have left, whatever happens to the rest.
    expect(calls).toEqual(['dates', 'push', 'beat evening', 'files', 'counters']);
  });

  it('a clock that breaks before the notifications left has not struck', async () => {
    const { GET } = await import('./couple-ritual/route');
    drainPushJobs.mockRejectedValueOnce(new Error('boom'));
    await expect(GET(req('couple-ritual', 'Bearer test-secret'))).rejects.toThrow('boom');
    expect(beat).not.toHaveBeenCalled();
  });

  it('push-drain refuses a wrong secret and drains with the right one', async () => {
    const { GET, POST } = await import('./push-drain/route');
    expect((await GET(req('push-drain', 'Bearer nope'))).status).toBe(401);
    expect((await POST(req('push-drain', 'Bearer test-secret'))).status).toBe(200);
    expect(drainPushJobs).toHaveBeenCalledTimes(1);
    // Then the alerts whose first message could not leave.
    expect(calls).toEqual(['push', 'beat push', 'notify']);
  });
});
