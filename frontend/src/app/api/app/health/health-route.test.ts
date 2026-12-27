import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { describeDb, testDb } from '@/test-utils/noidue-db';

vi.mock('@/lib/server/noidue/admin/notify', () => ({
  notifyAdmins: vi.fn(async () => undefined),
  mailWhenDown: vi.fn(async () => undefined),
}));

import { adminDay } from '@/lib/server/noidue/admin/counters';
import { listAlerts } from '@/lib/server/noidue/admin/alerts';
import { purgeOldMarks } from '@/lib/server/noidue/once';
import { POST } from './route';

beforeEach(() => vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64')));
afterEach(() => vi.unstubAllEnvs());

let ip = 0;
const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest('https://test/api/app/health', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-csrf-token': 'mobile',
        'x-forwarded-for': `10.1.0.${++ip}`,
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );
const report = (over: object = {}) => ({
  id: randomUUID(),
  platform: 'android',
  sessions: 1,
  crashes: [],
  ...over,
});
const crash = (over: object = {}) => ({ app: '1.0.3', os: '15', error: 'TypeError', ...over });
const counters = async () =>
  Object.fromEntries((await testDb.dailyCounter.findMany()).map((c) => [c.name, c.value]));

describeDb('POST /api/app/health', () => {
  it('counts openings and crashes by system, on the day of Rome', async () => {
    expect((await send(report({ sessions: 3 }))).status).toBe(200);
    expect((await send(report({ sessions: 1, crashes: [crash()] }))).status).toBe(200);
    expect((await send(report({ platform: 'ios', sessions: 2 }))).status).toBe(200);
    expect(await counters()).toEqual({
      'session.android': 4,
      'crash.android': 1,
      'session.ios': 2,
    });
    const days = (await testDb.dailyCounter.findMany()).map((c) => c.day);
    expect(new Set(days)).toEqual(new Set([adminDay(new Date())]));
  });

  it('a crash opens an alert that says the version and the system, and nobody', async () => {
    const giulia = await testDb.user.create({ data: { email: 'giulia@noidue.test' } });
    await send(
      report({ crashes: [crash(), crash(), crash({ os: '14' }), crash({ error: undefined })] }),
      { authorization: `Bearer ${giulia.id}` },
    );
    await vi.waitFor(async () => expect((await listAlerts()).open).toHaveLength(2));
    const { open } = await listAlerts();
    expect(open.find((a) => a.detail.error)).toMatchObject({
      kind: 'crash',
      detail: { platform: 'android', app: '1.0.3', error: 'TypeError' },
      count: 3,
      couples: 0,
      devices: ['Android 14 · v1.0.3', 'Android 15 · v1.0.3'],
    });
    expect(open.find((a) => !a.detail.error)).toMatchObject({ count: 1 });
    const kept = JSON.stringify(await testDb.adminAlert.findMany());
    expect(kept).not.toContain(giulia.id);
  });

  it('takes what the app writes: the screen, then the error (mobile/src/lib/salute.ts)', async () => {
    const written = ['giochi.TypeError', 'inizio.gia_in_coppia.TypeError', 'Error', undefined];
    const res = await send(report({ crashes: written.map((error) => crash({ error })) }));
    expect(res.status).toBe(200);
    expect(await counters()).toMatchObject({ 'crash.android': 4 });
  });

  it('the same report sent again (its answer was lost) counts once', async () => {
    const same = report({ sessions: 2, crashes: [crash()] });
    const [a, b] = await Promise.all([send(same), send(same)]);
    expect([a.status, b.status, (await send(same)).status]).toEqual([200, 200, 200]);
    expect(await counters()).toEqual({ 'session.android': 2, 'crash.android': 1 });
    await vi.waitFor(async () => expect((await listAlerts()).open[0]?.count).toBe(1));
  });

  it('refuses free text, absurd numbers and an empty report', async () => {
    for (const wrong of [
      report({ sessions: 0 }),
      report({ sessions: -1 }),
      report({ sessions: 1.5 }),
      report({ sessions: 100_000 }),
      report({ platform: 'web' }),
      report({ id: 'x' }),
      report({ crashes: [crash({ error: 'Cannot read « ti amo »' })] }),
      report({ crashes: [crash({ error: 'x'.repeat(200) })] }),
      report({ crashes: [crash({ app: 'la mia app' })] }),
      report({ crashes: [crash({ os: 'Pixel di Giulia' })] }),
      report({ crashes: Array.from({ length: 21 }, () => crash()) }),
      {},
    ])
      expect((await send(wrong)).status, JSON.stringify(wrong)).toBe(400);
    expect(await counters()).toEqual({});
    expect((await send(report(), { 'x-csrf-token': '' })).status).toBe(403);
  });

  it('a phone that says nothing of its system still counts', async () => {
    expect((await send(report({ crashes: [{}] }))).status).toBe(200);
    await vi.waitFor(async () => expect((await listAlerts()).open).toHaveLength(1));
    expect((await listAlerts()).open[0]).toMatchObject({
      detail: { platform: 'android' },
      devices: [],
    });
  });

  it('too many from the same address are asked to come back later', async () => {
    const same = { 'x-forwarded-for': '10.9.9.9' };
    const answers: number[] = [];
    for (let i = 0; i < 121; i++) answers.push((await send(report(), same)).status);
    expect(answers.filter((s) => s === 200)).toHaveLength(120);
    expect(answers.at(-1)).toBe(429);
  });

  it('its marks are forgotten after two days', async () => {
    await send(report());
    const after = (hours: number) => new Date(Date.now() + hours * 3_600_000);
    expect(await purgeOldMarks(after(47))).toBe(0);
    expect(await purgeOldMarks(after(49))).toBe(1);
    expect(await testDb.appReport.count()).toBe(0);
  });
});
