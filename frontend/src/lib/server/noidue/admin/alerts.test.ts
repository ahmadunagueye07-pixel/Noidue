import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { makeCouple } from '@/test-utils/noidue-couples';

vi.mock('./notify', () => ({
  notifyAdmins: vi.fn(async () => undefined),
  mailWhenDown: vi.fn(async () => undefined),
}));

import { listAlerts, noteAlert, openAlertCount, resolveAlert } from './alerts';
import { mailWhenDown, notifyAdmins } from './notify';

const NOW = new Date('2026-12-27T20:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const ROUTE = 'POST /api/couple/memories';

beforeEach(() => vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64')));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describeDb('noteAlert', () => {
  it('the same breakdown, 37 times at once, is one alert counted 37 times', async () => {
    await Promise.all(
      Array.from({ length: 37 }, (_, i) =>
        noteAlert('media', { route: ROUTE, code: 'STORAGE_UNAVAILABLE' }, { now: later(i) }),
      ),
    );
    const { open } = await listAlerts();
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({
      kind: 'media',
      severity: 'CRIT',
      service: 'MEDIA',
      detail: { route: ROUTE, code: 'STORAGE_UNAVAILABLE' },
      count: 37,
      couples: 0,
      firstAt: NOW,
      lastAt: later(36),
      doneAt: null,
    });
    // The owner is told of the breakdown, not of each request that met it.
    expect(notifyAdmins).toHaveBeenCalledTimes(1);
  });

  it('two different breakdowns are two alerts, the most serious first', async () => {
    await noteAlert('late', { minutes: 9 }, { now: later(3) });
    await noteAlert('error', { route: ROUTE, error: 'TypeError' }, { now: later(2) });
    await noteAlert('error', { route: ROUTE, error: 'RangeError' }, { now: later(1) });
    await noteAlert('media', { route: ROUTE, code: 'STORAGE_UNAVAILABLE' }, { now: NOW });
    const { open } = await listAlerts();
    expect(open.map((a) => [a.severity, a.detail.error])).toEqual([
      ['CRIT', undefined],
      ['WARN', 'TypeError'],
      ['WARN', 'RangeError'],
      ['INFO', undefined],
    ]);
  });

  it('counts the couples it touched without being able to name them', async () => {
    const [a, b] = [
      await makeCouple({ start: '2026-12-20' }),
      await makeCouple({ start: '2026-12-20' }),
    ];
    const alone = await makeUser('Sola');
    for (const userId of [a.users[0], a.users[1], b.users[0], a.users[0], alone])
      await noteAlert('error', { route: ROUTE, error: 'TypeError' }, { userId, now: NOW });
    await noteAlert('late', { minutes: 6 }, { coupleIds: [a.id, b.id], now: NOW });
    const { open } = await listAlerts();
    expect(open.map((x) => [x.kind, x.count, x.couples])).toEqual([
      ['error', 5, 2],
      ['late', 1, 2],
    ]);
    const rows = await testDb.adminAlert.findMany();
    const kept = JSON.stringify(rows);
    for (const secret of [a.id, b.id, ...a.users, ...b.users, alone])
      expect(kept).not.toContain(secret);
    // The same couple does not look the same from one alert to the other.
    const [error, late] = ['error', 'late'].map((k) => rows.find((r) => r.kind === k)!.seen);
    expect(error!.some((x) => late!.includes(x))).toBe(false);
  });

  it('keeps five devices, and the longest delay', async () => {
    for (const v of ['8', '9', '10', '11', '12', '13', '13'])
      await noteAlert(
        'late',
        { minutes: Number(v) },
        { device: `Android ${v} · v1.0.0`, now: NOW },
      );
    await noteAlert('late', { minutes: 7 }, { now: NOW });
    const [alert] = (await listAlerts()).open;
    expect(alert!.devices).toHaveLength(5);
    expect(alert!.detail.minutes).toBe(13);
    expect(alert!.count).toBe(8);
  });

  it('a silence is one event, however often it is noticed', async () => {
    await noteAlert('clock', { job: 'evening' }, { since: later(-20), once: true, now: NOW });
    await noteAlert('clock', { job: 'evening' }, { since: later(-20), once: true, now: later(5) });
    expect((await listAlerts()).open[0]).toMatchObject({
      count: 1,
      firstAt: later(-20),
      lastAt: later(5),
    });
  });

  it('a flood of different alerts from phones ends up in a single one', async () => {
    await testDb.adminAlert.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({
        id: `known-${i}`,
        openKey: `crash|x${i}`,
        kind: 'crash',
        severity: 'WARN',
        service: 'APP',
        firstAt: NOW,
        lastAt: NOW,
      })),
    });
    for (const name of ['A', 'B', 'C'])
      await noteAlert('crash', { platform: 'ios', app: '1.0.0', error: name }, { now: NOW });
    const rest = await testDb.adminAlert.findMany({
      where: { id: { not: { startsWith: 'known-' } } },
    });
    expect(rest).toHaveLength(1);
    expect(rest[0]).toMatchObject({ kind: 'crash', count: 3, detail: {} });
  });
});

describeDb('resolveAlert', () => {
  it('done: a note, the time, and no more trace of who it touched', async () => {
    const c = await makeCouple({ start: '2026-12-20' });
    await noteAlert(
      'error',
      { route: ROUTE, error: 'TypeError' },
      { userId: c.users[0], now: NOW },
    );
    const { id } = (await listAlerts()).open[0]!;
    expect(await resolveAlert(id, 'corrigé dans la v1.0.4', later(10))).toBe('done');
    const { open, done } = await listAlerts();
    expect(open).toEqual([]);
    expect(done[0]).toMatchObject({
      id,
      couples: 1,
      note: 'corrigé dans la v1.0.4',
      doneAt: later(10),
    });
    expect((await testDb.adminAlert.findUniqueOrThrow({ where: { id } })).seen).toEqual([]);
  });

  it('comes back after that: a new alert, and the owner is told again', async () => {
    const again = () =>
      noteAlert('error', { route: ROUTE, error: 'TypeError' }, { now: later(20) });
    await again();
    const { id } = (await listAlerts()).open[0]!;
    await resolveAlert(id, undefined, later(21));
    await again();
    const { open, done } = await listAlerts();
    expect([open.length, done.length]).toEqual([1, 1]);
    expect(open[0]!.id).not.toBe(id);
    expect(open[0]!.count).toBe(1);
    expect(notifyAdmins).toHaveBeenCalledTimes(2);
  });

  it('twice, or an alert that does not exist: nothing breaks', async () => {
    await noteAlert('late', { minutes: 6 }, { now: NOW });
    const { id } = (await listAlerts()).open[0]!;
    await resolveAlert(id, 'la première note', later(1));
    expect(await resolveAlert(id, 'une autre', later(2))).toBe('already');
    expect((await listAlerts()).done[0]).toMatchObject({
      note: 'la première note',
      doneAt: later(1),
    });
    expect(await resolveAlert('nope', undefined, NOW)).toBe('unknown');
  });
});

describeDb('openAlertCount', () => {
  it('counts what is still open, for the menu', async () => {
    expect(await openAlertCount()).toBe(0);
    await noteAlert('media', { route: ROUTE, code: 'STORAGE_UNAVAILABLE' }, { now: NOW });
    await noteAlert('media', { route: ROUTE, code: 'OTHER' }, { now: NOW });
    const { open } = await listAlerts();
    expect(await openAlertCount()).toBe(open.length);
    await resolveAlert(open[0]!.id, undefined, later(1));
    expect(await openAlertCount()).toBe(open.length - 1);
  });
});

describeDb('when the alert itself cannot be written', () => {
  const failing = (err: unknown) => vi.spyOn(testDb, '$queryRaw').mockRejectedValueOnce(err);

  it('the database is down: the e-mail leaves all the same, and nothing is thrown', async () => {
    failing(Object.assign(new Error('postgres://secret'), { code: 'P1001' }));
    await expect(noteAlert('error', { route: ROUTE }, { now: NOW })).resolves.toBeUndefined();
    expect(mailWhenDown).toHaveBeenCalledExactlyOnceWith(NOW);
  });

  it('any other failure does not cry wolf', async () => {
    failing(new Error('syntax'));
    await expect(noteAlert('error', { route: ROUTE }, { now: NOW })).resolves.toBeUndefined();
    expect(mailWhenDown).not.toHaveBeenCalled();
  });
});
