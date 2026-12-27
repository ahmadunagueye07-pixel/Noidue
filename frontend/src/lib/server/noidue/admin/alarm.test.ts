// De bout en bout : une vraie route de l'app répond 503, et le porteur est
// prévenu. Seuls l'envoi vers le téléphone et le stockage sont simulés.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { asUser } from '@/test-utils/noidue-auth';
import { describeDb, testDb } from '@/test-utils/noidue-db';
import { makeCouple } from '@/test-utils/noidue-couples';
import { OWNER, signedInOwner } from '@/test-utils/noidue-console';

vi.mock('./web-push', async (real) => ({
  ...(await real<typeof import('./web-push')>()),
  sendWebPush: vi.fn(async () => 'sent'),
}));

import { POST as upload } from '@/app/api/couple/media/uploads/route';
import { setStorageForTests } from '../storage';
import { supervisionData } from './supervision';
import { sendWebPush } from './web-push';

beforeEach(() => {
  vi.stubEnv('NOIDUE_ADMIN_EMAILS', OWNER);
  vi.stubEnv('NOIDUE_DATA_KEY', Buffer.alloc(32, 7).toString('base64'));
  setStorageForTests(null);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  setStorageForTests(undefined);
});

describeDb('a breakdown in the app', () => {
  it('reaches the owner, once, with what they need and nothing about the couple', async () => {
    const { userId: owner } = await signedInOwner();
    await testDb.adminDevice.create({
      data: { userId: owner, endpoint: 'https://web.push.apple.com/x', p256dh: 'p', auth: 'a' },
    });
    const couple = await makeCouple({ start: '2026-12-20' });
    const photo = {
      purpose: 'memory',
      kind: 'PHOTO',
      mime: 'image/jpeg',
      bytes: 1000,
      thumbBytes: 100,
    };
    for (const who of [0, 1, 0]) {
      const res = await upload(
        asUser(couple.users[who]!, 'POST', '/api/couple/media/uploads', photo),
      );
      expect([res.status, await res.json()]).toEqual([503, { error: 'STORAGE_NOT_CONFIGURED' }]);
    }
    await vi.waitFor(async () => {
      expect((await testDb.adminAlert.findFirst())?.count).toBe(3);
      expect(sendWebPush).toHaveBeenCalled();
    });
    const { open, errors503 } = await supervisionData();
    expect(errors503).toBe(3);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({
      kind: 'media',
      severity: 'CRIT',
      service: 'MEDIA',
      detail: { route: 'POST /api/couple/media/uploads', code: 'STORAGE_NOT_CONFIGURED' },
      couples: 1,
    });
    expect(sendWebPush).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendWebPush).mock.calls[0]![1]).toMatchObject({
      title: "Le stockage des photos n'est pas branché",
    });
    const kept = JSON.stringify([await testDb.adminAlert.findMany(), open]);
    for (const secret of [couple.id, ...couple.users]) expect(kept).not.toContain(secret);
  });
});
