import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { asUser } from '@/test-utils/noidue-auth';
import { fakeStorage, jpegBytes, type FakeStorage } from '@/test-utils/noidue-storage';
import { generateKey } from '@/lib/server/crypto';
import { setStorageForTests } from '@/lib/server/noidue/storage';
import { POST as postCouple } from './route';
import { POST as postJoin } from './join/route';
import { POST as postUpload } from './media/uploads/route';
import { GET as getMemories, POST as postMemory } from './memories/route';
import {
  DELETE as deleteMemoryRoute,
  GET as getMemoryRoute,
  PATCH as patchMemory,
} from './memories/[id]/route';
import { POST as postDaily } from './daily-photo/route';
import { GET as getGarden, POST as postGarden } from '../me/garden/route';
import { DELETE as deleteNote } from '../me/garden/[id]/route';

const drainSoon = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/noidue/storage-purge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/noidue/storage-purge')>()),
  drainSoon,
}));

let st: FakeStorage;
beforeEach(() => {
  st = fakeStorage();
  setStorageForTests(st);
  vi.stubEnv('NOIDUE_DATA_KEY', generateKey());
});
afterEach(() => {
  setStorageForTests(undefined);
  vi.unstubAllEnvs();
  drainSoon.mockClear();
});

async function pair(a = 'Giulia', b = 'Marco'): Promise<[string, string]> {
  const [g, m] = [await makeUser(a), await makeUser(b)];
  const c = await (await postCouple(asUser(g, 'POST', '/api/couple'))).json();
  await postJoin(asUser(m, 'POST', '/api/couple/join', { code: c.inviteCode }));
  return [g, m];
}

const params = <P>(p: P) => ({ params: Promise.resolve(p) });
const PHOTO = { kind: 'PHOTO', mime: 'image/jpeg', bytes: 2_000, thumbBytes: 300 };

async function uploaded(userId: string, purpose: 'memory' | 'daily' = 'memory') {
  const res = await postUpload(
    asUser(userId, 'POST', '/api/couple/media/uploads', { purpose, ...PHOTO }),
  );
  expect(res.status).toBe(201);
  expect(res.headers.get('cache-control')).toBe('no-store');
  const t = await res.json();
  st.put(t.file.url, jpegBytes(PHOTO.bytes), 'image/jpeg');
  st.put(t.thumb.url, jpegBytes(PHOTO.thumbBytes), 'image/jpeg');
  return t.uploadId as string;
}

describeDb('memory routes', () => {
  it('upload, confirm, list, read, edit, delete', async () => {
    const [g, m] = await pair();
    const uploadId = await uploaded(g);
    const created = await postMemory(
      asUser(g, 'POST', '/api/couple/memories', {
        uploadId,
        title: 'Firenze',
        place: 'Ponte Vecchio',
        day: '2025-08-14',
        width: 2048,
        height: 1536,
      }),
    );
    expect(created.status).toBe(201);
    const mem = await created.json();
    expect(mem).toMatchObject({ id: uploadId, title: 'Firenze', mine: true });
    // What the phone sent leaves the storage right after the answer.
    expect(drainSoon).toHaveBeenCalledTimes(1);

    const list = await getMemories(asUser(m, 'GET', '/api/couple/memories?limit=10'));
    expect(list.status).toBe(200);
    expect(list.headers.get('cache-control')).toBe('no-store');
    expect((await list.json()).items).toEqual([
      { type: 'memory', memory: expect.objectContaining({ id: uploadId, mine: false }) },
    ]);

    const one = await getMemoryRoute(
      asUser(m, 'GET', `/api/couple/memories/${uploadId}`),
      params({ id: uploadId }),
    );
    expect(one.status).toBe(200);
    expect((await one.json()).memory.id).toBe(uploadId);

    const edited = await patchMemory(
      asUser(g, 'PATCH', `/api/couple/memories/${uploadId}`, { title: 'Siena', place: null }),
      params({ id: uploadId }),
    );
    expect(await edited.json()).toMatchObject({ title: 'Siena', place: null });
    const notMine = await patchMemory(
      asUser(m, 'PATCH', `/api/couple/memories/${uploadId}`, { title: 'Mio' }),
      params({ id: uploadId }),
    );
    expect(notMine.status).toBe(404);

    const gone = await deleteMemoryRoute(
      asUser(g, 'DELETE', `/api/couple/memories/${uploadId}`),
      params({ id: uploadId }),
    );
    expect(gone.status).toBe(204);
    expect(drainSoon).toHaveBeenCalledTimes(2);
    const again = await getMemoryRoute(
      asUser(g, 'GET', `/api/couple/memories/${uploadId}`),
      params({ id: uploadId }),
    );
    expect(again.status).toBe(404);
  });

  it('refuses the unauthenticated and the malformed', async () => {
    const [g] = await pair();
    expect(
      (
        await postUpload(
          asUser(null, 'POST', '/api/couple/media/uploads', { purpose: 'memory', ...PHOTO }),
        )
      ).status,
    ).toBe(401);
    expect((await getMemories(asUser(null, 'GET', '/api/couple/memories'))).status).toBe(401);
    expect((await getGarden(asUser(null, 'GET', '/api/me/garden'))).status).toBe(401);
    for (const body of [
      { purpose: 'memory', ...PHOTO, bytes: '2000' },
      { purpose: 'memory', ...PHOTO, mime: 'image/png' },
      { purpose: 'album', ...PHOTO },
      { purpose: 'memory', ...PHOTO, thumbBytes: 2_000_000 },
    ]) {
      const res = await postUpload(asUser(g, 'POST', '/api/couple/media/uploads', body));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('INVALID_INPUT');
    }
    expect((await getMemories(asUser(g, 'GET', '/api/couple/memories?limit=abc'))).status).toBe(
      400,
    );
    expect(
      (await getMemories(asUser(g, 'GET', `/api/couple/memories?cursor=${'a'.repeat(201)}`)))
        .status,
    ).toBe(400);
    expect(
      (await getMemories(asUser(g, 'GET', `/api/couple/memories?project=${'p'.repeat(65)}`)))
        .status,
    ).toBe(400);
    const bad = await postMemory(
      asUser(g, 'POST', '/api/couple/memories', { uploadId: 'x', day: '2025-01-01' }),
    );
    expect(bad.status).toBe(400);
  });

  it('error codes travel as HTTP: 503 without storage, 409 for a second photo of the day, 422 for a fake file', async () => {
    const [g, m] = await pair();
    const first = await uploaded(g, 'daily');
    const second = await uploaded(g, 'daily');
    expect(
      (
        await postDaily(
          asUser(g, 'POST', '/api/couple/daily-photo', { uploadId: first, caption: 'Noi' }),
        )
      ).status,
    ).toBe(201);
    const refused = await postDaily(
      asUser(g, 'POST', '/api/couple/daily-photo', { uploadId: second }),
    );
    expect(refused.status).toBe(409);
    expect((await refused.json()).error).toBe('DAILY_EXISTS');
    // Its files leave the storage right after the answer (as do the sent
    // files of the first one).
    expect(drainSoon).toHaveBeenCalledTimes(2);
    const early = await postUpload(
      asUser(g, 'POST', '/api/couple/media/uploads', { purpose: 'daily', ...PHOTO }),
    );
    expect(early.status).toBe(409);

    const res = await postUpload(
      asUser(m, 'POST', '/api/couple/media/uploads', { purpose: 'memory', ...PHOTO }),
    );
    const t = await res.json();
    st.put(t.file.url, new Uint8Array(PHOTO.bytes), 'image/jpeg');
    st.put(t.thumb.url, jpegBytes(PHOTO.thumbBytes), 'image/jpeg');
    const fake = await postMemory(
      asUser(m, 'POST', '/api/couple/memories', {
        uploadId: t.uploadId,
        title: 'x',
        day: '2025-01-01',
      }),
    );
    expect(fake.status).toBe(422);
    expect(drainSoon).toHaveBeenCalledTimes(3);

    setStorageForTests(null);
    const off = await postUpload(
      asUser(g, 'POST', '/api/couple/media/uploads', { purpose: 'memory', ...PHOTO }),
    );
    expect(off.status).toBe(503);
    expect((await off.json()).error).toBe('STORAGE_NOT_CONFIGURED');
    const list = await getMemories(asUser(g, 'GET', '/api/couple/memories'));
    expect((await list.json()).enabled).toBe(false);
  });
});

describeDb('garden routes', () => {
  it('add, list, delete my notes; never cached; the partner sees none', async () => {
    const [g, m] = await pair();
    const added = await postGarden(
      asUser(g, 'POST', '/api/me/garden', { text: 'Fiori gialli, non rose' }),
    );
    expect(added.status).toBe(201);
    expect(added.headers.get('cache-control')).toBe('no-store');
    const note = await added.json();
    const mine = await getGarden(asUser(g, 'GET', '/api/me/garden'));
    expect(mine.headers.get('cache-control')).toBe('no-store');
    expect((await mine.json()).notes.map((n: { text: string }) => n.text)).toEqual([
      'Fiori gialli, non rose',
    ]);
    expect((await (await getGarden(asUser(m, 'GET', '/api/me/garden'))).json()).notes).toEqual([]);

    const his = await deleteNote(
      asUser(m, 'DELETE', `/api/me/garden/${note.id}`),
      params({ id: note.id }),
    );
    expect(his.status).toBe(404);
    const done = await deleteNote(
      asUser(g, 'DELETE', `/api/me/garden/${note.id}`),
      params({ id: note.id }),
    );
    expect(done.status).toBe(204);
    expect(await testDb.gardenNote.count()).toBe(0);

    for (const body of [{ text: '' }, { text: 42 }, {}, { text: 'x'.repeat(400) }])
      expect((await postGarden(asUser(g, 'POST', '/api/me/garden', body))).status).toBe(400);
  });
});
