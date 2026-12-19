import { describe, expect, it } from 'vitest';
import { prismaMock } from '@/test-utils/prisma-mock';
import { asUser } from '@/test-utils/noidue-auth';
import { DELETE as deletePushToken, PUT as putPushToken } from './push-token/route';
import { GET as getProfile, PATCH as patchProfile } from './profile/route';
import { POST as signOut } from './sign-out/route';

describe('PUT /api/me/push-token', () => {
  it('401 without a session', async () => {
    const res = await putPushToken(asUser(null, 'PUT', '/api/me/push-token', { token: 'x' }));
    expect(res.status).toBe(401);
  });

  it('400 INVALID_PUSH_TOKEN for a non-Expo token', async () => {
    const res = await putPushToken(asUser('u1', 'PUT', '/api/me/push-token', { token: 'abc' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'INVALID_PUSH_TOKEN' });
  });

  it('stores a valid Expo token', async () => {
    const token = 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]';
    const res = await putPushToken(asUser('u1', 'PUT', '/api/me/push-token', { token }));
    expect(res.status).toBe(204);
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { pushToken: token },
    });
  });

  it('detaches the token from any other account on the same phone', async () => {
    const token = 'ExponentPushToken[yyyyyyyyyyyyyyyyyyyyyy]';
    await putPushToken(asUser('u2', 'PUT', '/api/me/push-token', { token }));
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
      where: { pushToken: token, id: { not: 'u2' } },
      data: { pushToken: null },
    });
  });
});

describe('DELETE /api/me/push-token', () => {
  it('clears the token at sign-out', async () => {
    const res = await deletePushToken(asUser('u1', 'DELETE', '/api/me/push-token'));
    expect(res.status).toBe(204);
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { pushToken: null },
    });
  });
});

describe('POST /api/me/sign-out', () => {
  it('401 without a session', async () => {
    const res = await signOut(asUser(null, 'POST', '/api/me/sign-out'));
    expect(res.status).toBe(401);
    expect(prismaMock.user.updateMany).not.toHaveBeenCalled();
  });

  it('ends every token already issued and stops the notifications', async () => {
    const res = await signOut(asUser('u1', 'POST', '/api/me/sign-out'));
    expect(res.status).toBe(204);
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { pushToken: null, tokenVersion: { increment: 1 } },
    });
  });
});

describe('PATCH /api/me/profile', () => {
  it('400 INVALID_INPUT for an empty first name', async () => {
    const res = await patchProfile(asUser('u1', 'PATCH', '/api/me/profile', { firstName: '  ' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'INVALID_INPUT' });
  });

  it('updates first name and lock preference', async () => {
    prismaMock.user.update.mockResolvedValue({ firstName: 'Giulia', lockEnabled: false } as never);
    const res = await patchProfile(
      asUser('u1', 'PATCH', '/api/me/profile', { firstName: ' Giulia ', lockEnabled: false }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ firstName: 'Giulia', lockEnabled: false });
    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u1' },
        data: { firstName: 'Giulia', lockEnabled: false },
      }),
    );
  });
});

describe('GET /api/me/profile', () => {
  it('returns the preferences of Impostazioni', async () => {
    const profile = {
      firstName: 'Giulia',
      lockEnabled: true,
      notificationsEnabled: true,
      morningMoodTime: null,
    };
    prismaMock.user.findUnique.mockResolvedValue(profile as never);
    const res = await getProfile(asUser('u1', 'GET', '/api/me/profile'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(profile);
  });

  it('401 without a session', async () => {
    expect((await getProfile(asUser(null, 'GET', '/api/me/profile'))).status).toBe(401);
  });
});

describe('PATCH /api/me/profile — avvisi and morning weather', () => {
  it('turns notifications off and sets the morning time', async () => {
    prismaMock.user.update.mockResolvedValue({} as never);
    const res = await patchProfile(
      asUser('u1', 'PATCH', '/api/me/profile', {
        notificationsEnabled: false,
        morningMoodTime: '08:30',
      }),
    );
    expect(res.status).toBe(200);
    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { notificationsEnabled: false, morningMoodTime: '08:30' } }),
    );
  });

  it('null turns the morning weather off', async () => {
    prismaMock.user.update.mockResolvedValue({} as never);
    await patchProfile(asUser('u1', 'PATCH', '/api/me/profile', { morningMoodTime: null }));
    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { morningMoodTime: null } }),
    );
  });

  it('refuses a morning time outside 05:00–12:00', async () => {
    for (const morningMoodTime of ['04:59', '12:01', '21:00', '8:30', '25:00']) {
      const res = await patchProfile(asUser('u1', 'PATCH', '/api/me/profile', { morningMoodTime }));
      expect(res.status).toBe(400);
    }
  });
});
