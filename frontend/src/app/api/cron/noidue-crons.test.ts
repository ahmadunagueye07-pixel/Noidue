import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/server/leader-lease', () => ({
  withLease: vi.fn(async (_r: unknown, _n: string, _t: number, fn: () => Promise<void>) => fn()),
}));
vi.mock('@/lib/server/redis', () => ({ redis: null }));
vi.mock('@/lib/server/prisma', () => ({ prisma: {} }));
const runRitualTick = vi.fn(async () => ({ ritual: 2, reminder: 0 }));
const runMorningTick = vi.fn(async () => ({ morning: 1 }));
const drainPushJobs = vi.fn(async () => ({ sent: 3, failed: 0, dead: 0 }));
const purgeOldPushJobs = vi.fn(async () => 4);
vi.mock('@/lib/server/noidue/account', () => ({ purgeClosedCouples: vi.fn(async () => 0) }));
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
      sent: 3,
      forgotten: 4,
    });
    expect(runMorningTick).toHaveBeenCalled();
    expect(purgeOldPushJobs).toHaveBeenCalled();
    expect(drainPushJobs).toHaveBeenCalled();
  });

  it('push-drain refuses a wrong secret and drains with the right one', async () => {
    const { GET, POST } = await import('./push-drain/route');
    expect((await GET(req('push-drain', 'Bearer nope'))).status).toBe(401);
    expect((await POST(req('push-drain', 'Bearer test-secret'))).status).toBe(200);
    expect(drainPushJobs).toHaveBeenCalledTimes(1);
  });
});
