import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { describeDb, makeUser } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { fakeStorage, jpegBytes, type FakeStorage } from '@/test-utils/noidue-storage';
import { setStorageForTests } from '@/lib/server/noidue/storage';
import { POST as postCouple } from '../couple/route';
import { POST as postJoin } from '../couple/join/route';
import { POST as postUpload } from '../couple/media/uploads/route';
import { GET as getPhotos } from '../couple/photos/route';
import { DELETE as deletePhoto, PUT as putPhoto } from './photo/route';

const drainSoon = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/noidue/storage-purge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/noidue/storage-purge')>()),
  drainSoon,
}));

let st: FakeStorage;
beforeEach(() => {
  st = fakeStorage();
  setStorageForTests(st);
});
afterEach(() => {
  setStorageForTests(undefined);
  drainSoon.mockClear();
});

async function pair(): Promise<[string, string]> {
  const [g, m] = [await makeUser('Giulia'), await makeUser('Marco')];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}

const PROFILE = {
  purpose: 'profile',
  kind: 'PHOTO',
  mime: 'image/jpeg',
  bytes: 1_500,
  thumbBytes: 200,
};

async function uploaded(userId: string, file = jpegBytes(PROFILE.bytes)) {
  const res = await postUpload(asUser(userId, 'POST', '/api/couple/media/uploads', PROFILE));
  expect(res.status).toBe(201);
  const t = await res.json();
  st.put(t.file.url, file, 'image/jpeg');
  st.put(t.thumb.url, jpegBytes(PROFILE.thumbBytes), 'image/jpeg');
  return t.uploadId as string;
}

describeDb('profile photo routes', () => {
  it('upload, set, seen by the partner, replaced, removed', async () => {
    const [g, m] = await pair();
    const first = await uploaded(g);
    const set = await putPhoto(asUser(g, 'PUT', '/api/me/photo', { uploadId: first }));
    expect(set.status).toBe(200);
    expect(set.headers.get('cache-control')).toBe('no-store');
    // The photo is the server's checked copy of the upload: « <upload>.<copy> ».
    const firstId: string = (await set.json()).me.id;
    expect(firstId.startsWith(`${first}.`)).toBe(true);
    expect(drainSoon).toHaveBeenCalledTimes(1);

    const seen = await getPhotos(asUser(m, 'GET', '/api/couple/photos'));
    expect(seen.status).toBe(200);
    expect(seen.headers.get('cache-control')).toBe('no-store');
    expect(await seen.json()).toEqual({
      enabled: true,
      me: null,
      partner: { id: firstId, url: expect.any(String), thumbUrl: expect.any(String) },
    });

    const second = await uploaded(g);
    await putPhoto(asUser(g, 'PUT', '/api/me/photo', { uploadId: second }));
    const secondId: string = (
      await (await getPhotos(asUser(m, 'GET', '/api/couple/photos'))).json()
    ).partner.id;
    expect(secondId.startsWith(`${second}.`)).toBe(true);

    const gone = await deletePhoto(asUser(g, 'DELETE', '/api/me/photo'));
    expect(gone.status).toBe(200);
    expect((await gone.json()).me).toBeNull();
    expect(drainSoon).toHaveBeenCalledTimes(3);
    expect((await (await getPhotos(asUser(m, 'GET', '/api/couple/photos'))).json()).partner).toBe(
      null,
    );
  });

  it('refuses the unauthenticated, the forged and the malformed', async () => {
    const [g, m] = await pair();
    expect((await getPhotos(asUser(null, 'GET', '/api/couple/photos'))).status).toBe(401);
    expect((await putPhoto(asUser(null, 'PUT', '/api/me/photo', { uploadId: 'x' }))).status).toBe(
      401,
    );
    expect((await deletePhoto(asUser(null, 'DELETE', '/api/me/photo'))).status).toBe(401);
    // A mutation without its CSRF header never runs.
    const forged = new NextRequest('https://test/api/me/photo', {
      method: 'DELETE',
      headers: { authorization: `Bearer ${g}` },
    });
    expect((await deletePhoto(forged)).status).toBe(403);

    for (const body of [{}, { uploadId: '' }, { uploadId: 'u'.repeat(65) }, { uploadId: 3 }]) {
      const res = await putPhoto(asUser(g, 'PUT', '/api/me/photo', body));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('INVALID_INPUT');
    }
    for (const body of [
      { ...PROFILE, kind: 'VIDEO', mime: 'video/mp4' },
      { ...PROFILE, bytes: 3 * 1024 * 1024 + 1 },
    ]) {
      const res = await postUpload(asUser(g, 'POST', '/api/couple/media/uploads', body));
      expect(res.status).toBe(400);
    }
    // The partner's upload is not mine to use.
    const hers = await uploaded(g);
    const notMine = await putPhoto(asUser(m, 'PUT', '/api/me/photo', { uploadId: hers }));
    expect(notMine.status).toBe(404);
    expect((await notMine.json()).error).toBe('UPLOAD_NOT_FOUND');
  });

  it('error codes travel as HTTP: 422 for a fake file, 409 before the files, 503 without storage', async () => {
    const [g] = await pair();
    const res = await postUpload(asUser(g, 'POST', '/api/couple/media/uploads', PROFILE));
    const t = await res.json();
    const early = await putPhoto(asUser(g, 'PUT', '/api/me/photo', { uploadId: t.uploadId }));
    expect(early.status).toBe(409);
    expect((await early.json()).error).toBe('UPLOAD_INCOMPLETE');

    const fake = await uploaded(g, new Uint8Array(PROFILE.bytes));
    const refused = await putPhoto(asUser(g, 'PUT', '/api/me/photo', { uploadId: fake }));
    expect(refused.status).toBe(422);
    expect((await refused.json()).error).toBe('MEDIA_INVALID');
    // Its files leave the storage right after the answer.
    expect(drainSoon).toHaveBeenCalledTimes(1);

    setStorageForTests(null);
    expect(await (await getPhotos(asUser(g, 'GET', '/api/couple/photos'))).json()).toEqual({
      enabled: false,
      me: null,
      partner: null,
    });
    const off = await postUpload(asUser(g, 'POST', '/api/couple/media/uploads', PROFILE));
    expect(off.status).toBe(503);
    expect((await off.json()).error).toBe('STORAGE_NOT_CONFIGURED');
  });

  it('someone in no space cannot upload a profile photo', async () => {
    const alone = await makeUser('Sola');
    const res = await postUpload(asUser(alone, 'POST', '/api/couple/media/uploads', PROFILE));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe('NO_COUPLE');
    expect(await (await getPhotos(asUser(alone, 'GET', '/api/couple/photos'))).json()).toEqual({
      enabled: true,
      me: null,
      partner: null,
    });
  });
});
