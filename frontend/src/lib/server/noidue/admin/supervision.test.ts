import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';

vi.mock('./notify', () => ({
  notifyAdmins: vi.fn(async () => undefined),
  mailWhenDown: vi.fn(async () => undefined),
}));

import { setStorageForTests } from '../storage';
import { noteAlert } from './alerts';
import { supervisionData } from './supervision';

const NOW = new Date('2026-12-27T20:00:00Z');
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);
const DAY = 24 * 60;

beforeEach(() => {
  vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
  vi.stubEnv('GOOGLE_MOBILE_CLIENT_IDS', 'web');
  setStorageForTests({} as never);
});
afterEach(() => {
  vi.unstubAllEnvs();
  setStorageForTests(undefined);
});

const count = (name: string, day: string, value: number) =>
  testDb.dailyCounter.create({ data: { name, day, value } });
const states = async () =>
  Object.fromEntries((await supervisionData(NOW)).services.map((s) => [s.id, s.state]));

let n = 0;
const evening = (dueAt: Date, sentAt: Date | null, over: object = {}) =>
  testDb.pushJob.create({
    data: {
      userId: 'u',
      kind: 'ritual',
      title: 't',
      body: 'b',
      dedupeKey: `ritual:c:${++n}`,
      status: sentAt ? 'SENT' : 'DEAD',
      dueAt,
      sentAt,
      ...over,
    },
  });

describeDb('supervisionData', () => {
  it('nothing has happened yet: zero errors, and nothing invented', async () => {
    const d = await supervisionData(NOW);
    expect(d).toMatchObject({
      errors503: 0,
      sessions: 0,
      crashes: { android: 0, ios: 0 },
      onTime: { n: 0, of: 0 },
      open: [],
      done: [],
    });
  });

  it('errors over 30 days, sessions and crashes over 7', async () => {
    await count('error503', '2026-12-27', 2);
    await count('error503', '2026-11-28', 3);
    await count('error503', '2026-11-27', 100);
    await count('session.android', '2026-12-27', 40);
    await count('session.ios', '2026-12-21', 9);
    await count('session.ios', '2026-12-20', 1000);
    await count('crash.android', '2026-12-26', 1);
    await count('crash.ios', '2026-12-20', 50);
    expect(await supervisionData(NOW)).toMatchObject({
      errors503: 5,
      sessions: 49,
      crashes: { android: 1, ios: 0 },
    });
  });

  it('on time: at most one minute of the clock after, whatever the seconds', async () => {
    const due = new Date('2026-12-27T19:30:00Z');
    await evening(due, new Date('2026-12-27T19:30:02Z'));
    await evening(due, new Date('2026-12-27T19:31:59Z'));
    await evening(due, new Date('2026-12-27T19:32:00Z')); // late
    await evening(due, null, { lastError: 'HTTP_502' }); // never arrived
    // Not counted: no phone, notifications off, another notification, last week.
    await evening(due, new Date('2026-12-27T19:50:00Z'), { lastError: 'NO_TOKEN' });
    await evening(due, null, { status: 'SKIPPED', lastError: 'DISABLED' });
    await evening(due, new Date('2026-12-27T19:50:00Z'), { kind: 'ti_penso' });
    await evening(ago(8 * DAY), ago(8 * DAY - 30));
    expect((await supervisionData(NOW)).onTime).toEqual({ n: 2, of: 4 });
  });

  it('a service is degraded while an open alert on it is less than an hour old', async () => {
    await testDb.user.update({
      where: { id: await makeUser('Giulia') },
      data: { pushToken: 'ExponentPushToken[aaaaaaaaaaaa]' },
    });
    expect(await states()).toEqual({
      LOGIN: 'up',
      SERVER: 'up',
      MEDIA: 'up',
      PUSH: 'up',
      STORE: 'off',
    });
    await noteAlert('media', { code: 'STORAGE_UNAVAILABLE' }, { now: ago(59) });
    await noteAlert('error', { route: 'GET /api/me' }, { now: ago(61) });
    // Late once is not broken.
    await noteAlert('late', { minutes: 6 }, { now: ago(5) });
    expect(await states()).toMatchObject({ MEDIA: 'degraded', SERVER: 'up', PUSH: 'up' });
    await testDb.adminAlert.updateMany({ data: { doneAt: NOW, openKey: null } });
    expect(await states()).toMatchObject({ MEDIA: 'up' });
  });

  it('what waits for a key is « not connected yet », not broken', async () => {
    vi.stubEnv('GOOGLE_MOBILE_CLIENT_IDS', '');
    vi.stubEnv('APPLE_BUNDLE_ID', '');
    setStorageForTests(null);
    await noteAlert('media', { code: 'STORAGE_NOT_CONFIGURED' }, { now: NOW });
    expect(await states()).toEqual({
      LOGIN: 'off',
      SERVER: 'up',
      MEDIA: 'off',
      PUSH: 'off',
      STORE: 'off',
    });
  });
});
