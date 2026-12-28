import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { fromBrowser, OWNER, signedInOwner } from '@/test-utils/noidue-console';

vi.mock('@/lib/server/noidue/admin/notify', () => ({
  notifyAdmins: vi.fn(async () => undefined),
  mailWhenDown: vi.fn(async () => undefined),
  mailReady: vi.fn(() => true),
  sendTest: vi.fn(async () => ({ phones: 1, mail: true, tried: 2 })),
}));

import { listAlerts, noteAlert } from '@/lib/server/noidue/admin/alerts';
import { mailReady, sendTest } from '@/lib/server/noidue/admin/notify';
import { POST as resolve } from './alerts/[id]/route';
import { PUT as settings } from './notify/route';
import { DELETE as offPhone, PUT as onPhone } from './notify/device/route';
import { POST as test } from './notify/test/route';

beforeEach(() => {
  vi.stubEnv('NOIDUE_ADMIN_EMAILS', OWNER);
  vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const audits = () => testDb.adminAction.findMany({ orderBy: { createdAt: 'asc' } });
const KEYS = {
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};
const ENDPOINT = 'https://web.push.apple.com/QGxyz';

describeDb('POST /api/console/alerts/[id]: « Marquer comme traitée »', () => {
  const press = (id: string, body: unknown, token?: string) =>
    resolve(
      fromBrowser('POST', `/api/console/alerts/${id}`, body, token ? { token } : {}),
      params(id),
    );

  it('closes the alert with its note, and leaves a trace of who did it', async () => {
    const { token, userId } = await signedInOwner();
    await noteAlert('error', { route: 'GET /api/me' });
    const { id } = (await listAlerts()).open[0]!;
    const res = await press(id, { note: '  corrigé dans la v1.0.4 ' }, token);
    expect(res.status).toBe(200);
    expect((await listAlerts()).done[0]).toMatchObject({ id, note: 'corrigé dans la v1.0.4' });
    expect((await audits()).at(-1)).toMatchObject({
      actorId: userId,
      action: 'console.alert.done',
      targetType: 'alert',
      targetId: id,
    });
    // Pressed twice: the same answer, no second trace.
    const before = (await audits()).length;
    expect((await press(id, {}, token)).status).toBe(200);
    expect(await audits()).toHaveLength(before);
  });

  it('refuses a stranger, an unknown alert and a note that is too long', async () => {
    const { token } = await signedInOwner();
    await noteAlert('error', { route: 'GET /api/me' });
    const { id } = (await listAlerts()).open[0]!;
    expect((await press(id, {})).status).toBe(401);
    expect((await press('nope', {}, token)).status).toBe(404);
    expect((await press(id, { note: 'x'.repeat(201) }, token)).status).toBe(400);
    expect((await listAlerts()).open).toHaveLength(1);
  });
});

describeDb('« Être prévenu »', () => {
  const save = (body: unknown, token?: string) =>
    settings(fromBrowser('PUT', '/api/console/notify', body, token ? { token } : {}));

  it('keeps the mail and the level, each on its own', async () => {
    const { token, userId } = await signedInOwner();
    expect((await save({ mail: true }, token)).status).toBe(200);
    expect((await save({ level: 'CRIT' }, token)).status).toBe(200);
    const row = await testDb.adminProfile.findUniqueOrThrow({ where: { userId } });
    expect(row).toMatchObject({ notifyMail: true, notifyLevel: 'CRIT' });
    for (const wrong of [{}, { level: 'NONE' }, { mail: 'yes' }])
      expect((await save(wrong, token)).status).toBe(400);
    expect((await save({ mail: true })).status).toBe(401);
  });

  it('no mail service on this server: says so instead of pretending', async () => {
    const { token, userId } = await signedInOwner();
    vi.mocked(mailReady).mockReturnValueOnce(false);
    const res = await save({ mail: true }, token);
    expect([res.status, await res.json()]).toEqual([409, { error: 'MAIL_NOT_READY' }]);
    expect((await testDb.adminProfile.findUniqueOrThrow({ where: { userId } })).notifyMail).toBe(
      false,
    );
  });

  it('a phone is added once, moves to whoever uses it, and leaves', async () => {
    const { token, userId } = await signedInOwner();
    const add = (body: unknown) =>
      onPhone(fromBrowser('PUT', '/api/console/notify/device', body, { token }));
    expect((await add({ endpoint: ENDPOINT, ...KEYS })).status).toBe(200);
    expect((await add({ endpoint: ENDPOINT, ...KEYS })).status).toBe(200);
    expect(await testDb.adminDevice.findMany()).toMatchObject([{ userId, endpoint: ENDPOINT }]);
    const res = await offPhone(
      fromBrowser('DELETE', '/api/console/notify/device', { endpoint: ENDPOINT }, { token }),
    );
    expect(res.status).toBe(200);
    expect(await testDb.adminDevice.count()).toBe(0);
  });

  it('refuses an address that is not one of a push service, or wrong keys', async () => {
    const { token } = await signedInOwner();
    for (const wrong of [
      { endpoint: 'https://169.254.169.254/latest', ...KEYS },
      { endpoint: 'https://evil.example/x', ...KEYS },
      { endpoint: ENDPOINT, ...KEYS, auth: 'AAAA' },
      { endpoint: ENDPOINT, ...KEYS, p256dh: 'AAAA' },
      { endpoint: ENDPOINT },
    ]) {
      const res = await onPhone(fromBrowser('PUT', '/api/console/notify/device', wrong, { token }));
      expect(res.status, JSON.stringify(wrong)).toBe(400);
    }
    expect(await testDb.adminDevice.count()).toBe(0);
  });

  it('keeps the ten most recent phones of an owner', async () => {
    const { token, userId } = await signedInOwner();
    await testDb.adminDevice.createMany({
      data: Array.from({ length: 10 }, (_, i) => ({
        userId,
        endpoint: `https://web.push.apple.com/${i}`,
        ...KEYS,
        createdAt: new Date(Date.UTC(2026, 11, 1 + i)),
      })),
    });
    await onPhone(
      fromBrowser('PUT', '/api/console/notify/device', { endpoint: ENDPOINT, ...KEYS }, { token }),
    );
    const left = (await testDb.adminDevice.findMany()).map((d) => d.endpoint);
    expect(left).toHaveLength(10);
    expect(left).toContain(ENDPOINT);
    expect(left).not.toContain('https://web.push.apple.com/0');
  });

  it('the test alert: what left, no channel, nothing got through', async () => {
    const { token, userId } = await signedInOwner();
    const press = () => test(fromBrowser('POST', '/api/console/notify/test', {}, { token }));
    const ok = await press();
    expect([ok.status, await ok.json()]).toEqual([200, { phones: 1, mail: true }]);
    expect(sendTest).toHaveBeenCalledWith(userId, 'fr');
    vi.mocked(sendTest).mockResolvedValueOnce({ phones: 0, mail: false, tried: 0 });
    const none = await press();
    expect([none.status, await none.json()]).toEqual([409, { error: 'NO_CHANNEL' }]);
    vi.mocked(sendTest).mockResolvedValueOnce({ phones: 0, mail: false, tried: 1 });
    const failed = await press();
    expect([failed.status, await failed.json()]).toEqual([502, { error: 'NOT_SENT' }]);
    expect((await test(fromBrowser('POST', '/api/console/notify/test', {}))).status).toBe(401);
  });
});
