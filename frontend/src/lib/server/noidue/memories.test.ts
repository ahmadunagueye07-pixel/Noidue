import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { fakeStorage, jpegBytes, mp4Bytes, type FakeStorage } from '@/test-utils/noidue-storage';
import { deleteAccount, exportData, leaveCouple, purgeClosedCouples } from './account';
import { createCouple, joinCouple } from './couple';
import {
  CONFIRM_GRACE_MS,
  confirmDailyPhoto,
  confirmMemory,
  createUpload,
  deleteMemory,
  getMemory,
  listMemories,
  MEDIA_LIMITS,
  purgeExpiredUploads,
  updateMemory,
  type MemoryInput,
  type UploadInput,
} from './memories';
import { addProject, deleteProject } from './projects';
import { couplePrefix, setStorageForTests, userPrefix } from './storage';
import { drainStoragePurges } from './storage-purge';
import type { MemoriesDTO } from './types';

const NOW = new Date('2026-12-12T19:47:00Z'); // 20:47 in Rome
const TODAY = '2026-12-12';
const MIN = 60_000;
const H = 60 * MIN;
const later = (ms: number) => new Date(NOW.getTime() + ms);

let st: FakeStorage;
beforeEach(() => {
  st = fakeStorage();
  setStorageForTests(st);
});
afterEach(() => {
  setStorageForTests(undefined);
  vi.unstubAllEnvs();
});

/** Starts as a JPEG does (FF D8 FF). */
const isJpegLike = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/** The error code a call ends with, or 'ok'. */
const code = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: unknown) => (e as { code?: string }).code ?? String(e),
  );

async function pair(a = 'Giulia', b = 'Marco') {
  const g = await makeUser(a);
  const m = await makeUser(b);
  const c = await createCouple(g, NOW);
  await joinCouple(m, c.inviteCode, NOW);
  return { g, m, coupleId: c.id, inviteCode: c.inviteCode };
}

const PHOTO: UploadInput = {
  purpose: 'memory',
  kind: 'PHOTO',
  mime: 'image/jpeg',
  bytes: 2_000,
  thumbBytes: 300,
};

/** The phone's part: ask for an upload, then send both files as signed. */
async function send(userId: string, input: Partial<UploadInput> = {}, now = NOW) {
  const u = { ...PHOTO, ...input };
  const t = await createUpload(userId, u, now);
  st.put(t.file.url, u.kind === 'VIDEO' ? mp4Bytes(u.bytes) : jpegBytes(u.bytes), u.mime);
  st.put(t.thumb.url, jpegBytes(u.thumbBytes), 'image/jpeg');
  return t;
}

async function memory(userId: string, extra: Partial<MemoryInput> = {}, now = NOW) {
  const t = await send(userId, {}, now);
  return confirmMemory(
    userId,
    { uploadId: t.uploadId, title: 'Firenze', day: '2025-08-14', ...extra },
    now,
  );
}

async function daily(userId: string, now = NOW, caption?: string) {
  const t = await send(userId, { purpose: 'daily' }, now);
  return confirmDailyPhoto(userId, { uploadId: t.uploadId, caption }, now);
}

/** Every file of an upload's folder: what the phone sent (in/) and the server's copies. */
const keysOf = (id: string) => [...st.objects.keys()].filter((k) => k.includes(`/m/${id}/`));
/** The keys a memory shows. */
const shownKeys = async (id: string) => {
  const row = await testDb.memory.findUniqueOrThrow({ where: { id } });
  return [row.mediaKey, row.thumbKey];
};

describeDb('memories: upload, checks, album', () => {
  it('a photo goes from the phone to the album, for both partners', async () => {
    const { g, m, coupleId } = await pair();
    const t = await send(g);
    expect(t.file).toMatchObject({ mime: 'image/jpeg', bytes: 2_000 });
    expect(t.thumb).toMatchObject({ mime: 'image/jpeg', bytes: 300 });
    expect(new Date(t.expiresAt).getTime() - NOW.getTime()).toBe(15 * MIN);
    // The phone sends to the couple's folder, in the upload's own, under in/.
    expect(keysOf(t.uploadId).sort()).toEqual([
      `${couplePrefix(coupleId)}m/${t.uploadId}/in/full.jpg`,
      `${couplePrefix(coupleId)}m/${t.uploadId}/in/thumb.jpg`,
    ]);

    const mem = await confirmMemory(
      g,
      {
        uploadId: t.uploadId,
        title: '  Firenze,   agosto ',
        place: 'Piazzale Michelangelo',
        day: '2025-08-14',
        width: 2048,
        height: 1536,
      },
      NOW,
    );
    expect(mem).toMatchObject({
      id: t.uploadId,
      kind: 'PHOTO',
      title: 'Firenze, agosto',
      place: 'Piazzale Michelangelo',
      day: '2025-08-14',
      daily: false,
      mine: true,
      time: '20:47',
    });
    expect(mem.media).toMatchObject({ kind: 'PHOTO', width: 2048, height: 1536, durationMs: null });
    expect(mem.media.url).toContain(`ttl=${MEDIA_LIMITS.readTtlSeconds}`);
    // What is shown is the server's own copy, beside what was sent; what was
    // sent goes once the purges are drained.
    const [shown, shownThumb] = await shownKeys(mem.id);
    const copyFolder = shown!.slice(0, -'full.jpg'.length);
    expect(copyFolder).toMatch(/\/m\/[^/]+\/[0-9a-f]{16}\/$/);
    expect(copyFolder.startsWith(`${couplePrefix(coupleId)}m/${t.uploadId}/`)).toBe(true);
    expect(shownThumb).toBe(`${copyFolder}thumb.jpg`);
    expect(decodeURIComponent(mem.media.url)).toContain(shown);
    expect(await drainStoragePurges()).toBe(1);
    expect(keysOf(t.uploadId).sort()).toEqual([shown, shownThumb].sort());

    const seen = await listMemories(m, {}, NOW);
    expect(seen.enabled).toBe(true);
    expect(seen.items).toEqual([
      { type: 'memory', memory: expect.objectContaining({ id: mem.id, mine: false }) },
    ]);
    // A memory rings nobody (only the photo of the day does).
    expect(
      await testDb.pushJob.count({ where: { kind: { in: ['partner_photo', 'photo_saved'] } } }),
    ).toBe(0);
  });

  it('refuses what the app may not send', async () => {
    const { g } = await pair();
    for (const bad of [
      { mime: 'video/mp4' },
      { kind: 'VIDEO' as const, mime: 'image/jpeg' },
      { purpose: 'daily' as const, kind: 'VIDEO' as const, mime: 'video/mp4' },
      { mime: 'image/heic' },
      { bytes: 0 },
      { bytes: MEDIA_LIMITS.photoBytes + 1 },
      { kind: 'VIDEO' as const, mime: 'video/mp4', bytes: MEDIA_LIMITS.videoBytes + 1 },
      { thumbBytes: MEDIA_LIMITS.thumbBytes + 1 },
      { bytes: 10.5 },
    ])
      expect(await code(createUpload(g, { ...PHOTO, ...bad }, NOW))).toBe('INVALID_INPUT');
    expect(await testDb.mediaUpload.count()).toBe(0);
  });

  it('checks every file before keeping it', async () => {
    const { g } = await pair();
    const t = await createUpload(g, PHOTO, NOW);
    const input = { uploadId: t.uploadId, title: 'Firenze', day: TODAY };
    // Nothing arrived yet: try again later, the upload stays usable.
    expect(await code(confirmMemory(g, input, NOW))).toBe('UPLOAD_INCOMPLETE');
    st.put(t.file.url, jpegBytes(PHOTO.bytes), 'image/jpeg');
    expect(await code(confirmMemory(g, input, NOW))).toBe('UPLOAD_INCOMPLETE');
    st.put(t.thumb.url, jpegBytes(PHOTO.thumbBytes), 'image/jpeg');
    expect((await confirmMemory(g, input, NOW)).id).toBe(t.uploadId);

    // Right size and type announced, but not a JPEG inside.
    const fake = await createUpload(g, PHOTO, NOW);
    st.put(
      fake.file.url,
      new TextEncoder().encode('<html>'.padEnd(PHOTO.bytes, ' ')),
      'image/jpeg',
    );
    st.put(fake.thumb.url, jpegBytes(PHOTO.thumbBytes), 'image/jpeg');
    const fakeInput = { uploadId: fake.uploadId, title: 'x', day: TODAY };
    expect(await code(confirmMemory(g, fakeInput, NOW))).toBe('MEDIA_INVALID');
    expect(await code(confirmMemory(g, fakeInput, NOW))).toBe('UPLOAD_NOT_FOUND');
    // Its files leave the storage (and what was sent for the kept memory).
    expect(await drainStoragePurges()).toBe(2);
    expect(keysOf(fake.uploadId)).toEqual([]);
    expect(keysOf(t.uploadId).sort()).toEqual((await shownKeys(t.uploadId)).sort());

    // A thumbnail that is not a JPEG, a video that is not a video.
    const badThumb = await createUpload(g, PHOTO, NOW);
    st.put(badThumb.file.url, jpegBytes(PHOTO.bytes), 'image/jpeg');
    st.put(badThumb.thumb.url, new Uint8Array(PHOTO.thumbBytes), 'image/jpeg');
    expect(
      await code(confirmMemory(g, { uploadId: badThumb.uploadId, title: 'x', day: TODAY }, NOW)),
    ).toBe('MEDIA_INVALID');
    const video = { ...PHOTO, kind: 'VIDEO' as const, mime: 'video/mp4' };
    const badVideo = await createUpload(g, video, NOW);
    st.put(badVideo.file.url, jpegBytes(PHOTO.bytes), 'video/mp4');
    st.put(badVideo.thumb.url, jpegBytes(PHOTO.thumbBytes), 'image/jpeg');
    expect(
      await code(confirmMemory(g, { uploadId: badVideo.uploadId, title: 'x', day: TODAY }, NOW)),
    ).toBe('MEDIA_INVALID');
  });

  it('an object of another size or type than announced is refused', async () => {
    const { g, coupleId } = await pair();
    const t = await createUpload(g, PHOTO, NOW);
    // Written behind the signed URL's back (the real storage would refuse it).
    const base = `${couplePrefix(coupleId)}m/${t.uploadId}/in/`;
    st.objects.set(`${base}full.jpg`, { data: jpegBytes(PHOTO.bytes + 1), mime: 'image/jpeg' });
    st.objects.set(`${base}thumb.jpg`, { data: jpegBytes(PHOTO.thumbBytes), mime: 'image/jpeg' });
    expect(
      await code(confirmMemory(g, { uploadId: t.uploadId, title: 'x', day: TODAY }, NOW)),
    ).toBe('MEDIA_INVALID');
    const t2 = await createUpload(g, PHOTO, NOW);
    const base2 = `${couplePrefix(coupleId)}m/${t2.uploadId}/in/`;
    st.objects.set(`${base2}full.jpg`, { data: jpegBytes(PHOTO.bytes), mime: 'text/html' });
    st.objects.set(`${base2}thumb.jpg`, { data: jpegBytes(PHOTO.thumbBytes), mime: 'image/jpeg' });
    expect(
      await code(confirmMemory(g, { uploadId: t2.uploadId, title: 'x', day: TODAY }, NOW)),
    ).toBe('MEDIA_INVALID');
  });

  it('a file sent again after the check never reaches anyone, and goes the next day', async () => {
    const { g, m } = await pair();
    const t = await send(g);
    const input = { uploadId: t.uploadId, title: 'Firenze', day: TODAY };
    const mem = await confirmMemory(g, input, NOW);
    expect(await drainStoragePurges()).toBe(1); // what was sent
    const [shown, shownThumb] = await shownKeys(mem.id);
    const before = st.objects.get(shown!)!.data.slice();
    // The signed links still work for a while: other bytes, same size and type.
    const html = new TextEncoder().encode('<html>'.padEnd(PHOTO.bytes, ' '));
    st.put(t.file.url, html, 'image/jpeg');
    st.put(t.thumb.url, new Uint8Array(PHOTO.thumbBytes), 'image/jpeg');
    // A second confirmation finds the memory and copies nothing again.
    expect((await confirmMemory(g, input, NOW)).id).toBe(mem.id);
    expect(st.objects.get(shown!)!.data).toEqual(before);
    expect(isJpegLike(st.objects.get(shownThumb!)!.data)).toBe(true);
    // The partner is given the checked copy, never what was sent.
    const seen = await listMemories(m, {}, NOW);
    const item = seen.items[0];
    expect(item?.type === 'memory' && decodeURIComponent(item.memory.media.url)).toContain(shown);
    expect(JSON.stringify(seen)).not.toContain('/in/');
    // The next day the used upload is forgotten, and what was sent again goes.
    expect(keysOf(mem.id)).toHaveLength(4);
    expect(await purgeExpiredUploads(later(25 * H))).toBe(0);
    expect(await testDb.mediaUpload.count()).toBe(0);
    expect(await drainStoragePurges()).toBe(1);
    expect(keysOf(mem.id).sort()).toEqual([shown, shownThumb].sort());
  });

  it('a confirmation sent twice gives one memory, and one copy is kept', async () => {
    const { g } = await pair();
    const t = await send(g);
    const input = { uploadId: t.uploadId, title: 'Firenze', day: TODAY };
    const [a, b] = await Promise.all([confirmMemory(g, input, NOW), confirmMemory(g, input, NOW)]);
    expect(a.id).toBe(b.id);
    expect((await confirmMemory(g, input, later(MIN))).id).toBe(a.id);
    expect(await testDb.memory.count()).toBe(1);
    // The losing copy and what was sent are deleted; the copy shown stays.
    await drainStoragePurges();
    expect(keysOf(t.uploadId).sort()).toEqual((await shownKeys(a.id)).sort());
  });

  it('my partner sees my memory but cannot use my upload, edit or delete it; another couple sees nothing', async () => {
    const { g, m } = await pair();
    const t = await send(g);
    expect(
      await code(confirmMemory(m, { uploadId: t.uploadId, title: 'x', day: TODAY }, NOW)),
    ).toBe('UPLOAD_NOT_FOUND');
    const mem = await confirmMemory(g, { uploadId: t.uploadId, title: 'Firenze', day: TODAY }, NOW);
    expect((await getMemory(m, mem.id, NOW)).memory.mine).toBe(false);
    expect(await code(updateMemory(m, mem.id, { title: 'Mio' }, NOW))).toBe('NOT_FOUND');
    expect(await code(deleteMemory(m, mem.id))).toBe('NOT_FOUND');

    const other = await pair('Sara', 'Luca');
    expect(await code(getMemory(other.g, mem.id, NOW))).toBe('NOT_FOUND');
    expect(await code(updateMemory(other.g, mem.id, { title: 'Mio' }, NOW))).toBe('NOT_FOUND');
    expect(await code(deleteMemory(other.g, mem.id))).toBe('NOT_FOUND');
    expect((await listMemories(other.g, {}, NOW)).items).toEqual([]);
    expect(
      await code(confirmMemory(other.g, { uploadId: t.uploadId, title: 'x', day: TODAY }, NOW)),
    ).toBe('UPLOAD_NOT_FOUND');
  });

  it('title, place and date are checked; the date is the couple’s, not the server’s', async () => {
    const { g } = await pair();
    const t = await send(g);
    const base = { uploadId: t.uploadId, title: 'Firenze', day: '2025-08-14' };
    for (const bad of [
      { title: '   ' },
      { title: 'x'.repeat(MEDIA_LIMITS.title + 1) },
      { place: 'p'.repeat(MEDIA_LIMITS.place + 1) },
      { day: '2026-12-13' },
      { day: '1949-12-31' },
      { day: '2026-02-30' },
      { day: '12/12/2026' },
    ])
      expect(await code(confirmMemory(g, { ...base, ...bad }, NOW))).toBe('INVALID_INPUT');
    // 00:30 in Rome on the 13th while it is still the 12th in UTC.
    const lateNight = new Date('2026-12-12T23:30:00Z');
    const t2 = await send(g, {}, lateNight);
    const ok = await confirmMemory(
      g,
      { ...base, uploadId: t2.uploadId, day: '2026-12-13', place: '  ' },
      lateNight,
    );
    expect(ok).toMatchObject({ day: '2026-12-13', place: null });
  });

  it('a video: mp4 or mov, its length kept within a minute', async () => {
    const { g } = await pair();
    const t = await send(g, { kind: 'VIDEO', mime: 'video/quicktime', bytes: 5_000 });
    const v = await confirmMemory(
      g,
      { uploadId: t.uploadId, title: 'Mare', day: TODAY, durationMs: 75_000 },
      NOW,
    );
    expect(v.media).toMatchObject({ kind: 'VIDEO', durationMs: MEDIA_LIMITS.videoMs + 1_000 });
    expect(decodeURIComponent(v.media.url)).toContain('/full.mov');
    expect(decodeURIComponent(v.media.thumbUrl)).toContain('/thumb.jpg');
    // A photo has no length.
    const p = await memory(g, { durationMs: 3_000 });
    expect(p.media.durationMs).toBeNull();
  });

  it('projects: a memory belongs to a project of the couple; Noi shows the 3 latest and the count', async () => {
    const { g, m } = await pair();
    const project = await addProject(g, { type: 'VIAGGIO', title: 'Giappone' });
    const other = await pair('Sara', 'Luca');
    const foreign = await addProject(other.g, { type: 'CASA', title: 'Casa' });
    const t = await send(g);
    expect(
      await code(
        confirmMemory(
          g,
          { uploadId: t.uploadId, title: 'x', day: TODAY, projectId: foreign.id },
          NOW,
        ),
      ),
    ).toBe('NOT_FOUND');

    const ids: string[] = [];
    for (let i = 0; i < 4; i++)
      ids.push(
        (await memory(m, { title: `Tokyo ${i}`, projectId: project.id }, later(i * MIN))).id,
      );
    const noi = await listMemories(g, {}, later(10 * MIN));
    expect(noi.projects[project.id]).toMatchObject({ count: 4 });
    expect(noi.projects[project.id]!.photos.map((p) => p.title)).toEqual([
      'Tokyo 3',
      'Tokyo 2',
      'Tokyo 1',
    ]);
    expect(noi.projects[project.id]!.photos[0]!.thumbUrl).toContain('thumb.jpg');

    // « +1 »: the album of this project alone, newest first, in pages; no
    // photo of the day there. Another couple's project shows nothing.
    await daily(g, later(9 * MIN));
    await memory(g, { title: 'Senza progetto' }, later(9 * MIN));
    const one = await listMemories(g, { projectId: project.id, limit: 3 }, later(10 * MIN));
    expect(one.items.map((e) => e.type === 'memory' && e.memory.title)).toEqual([
      'Tokyo 3',
      'Tokyo 2',
      'Tokyo 1',
    ]);
    expect(one.daily).toEqual({ mine: null, partner: null });
    expect(one.projects).toEqual({});
    const rest = await listMemories(
      g,
      { projectId: project.id, limit: 3, cursor: one.nextCursor },
      later(10 * MIN),
    );
    expect(rest.items.map((e) => e.type === 'memory' && e.memory.title)).toEqual(['Tokyo 0']);
    expect(rest.nextCursor).toBeNull();
    expect((await listMemories(other.g, { projectId: project.id }, NOW)).items).toEqual([]);

    // Unlinked by its author; the project's deletion keeps the memory.
    await updateMemory(m, ids[3]!, { projectId: null }, NOW);
    await deleteProject(g, project.id);
    expect(await testDb.memory.count({ where: { projectId: { not: null } } })).toBe(0);
    expect(await testDb.memory.count({ where: { dailyDay: null } })).toBe(5);
  });

  it('edit: title, place, date and project, by the author only', async () => {
    const { g } = await pair();
    const project = await addProject(g, { type: 'CASA', title: 'Casa' });
    const mem = await memory(g);
    const edited = await updateMemory(
      g,
      mem.id,
      { title: 'Siena', place: null, day: '2024-05-01', projectId: project.id },
      NOW,
    );
    expect(edited).toMatchObject({
      title: 'Siena',
      place: null,
      day: '2024-05-01',
      projectId: project.id,
    });
    expect(await code(updateMemory(g, mem.id, { title: ' ' }, NOW))).toBe('INVALID_INPUT');
    expect(await code(updateMemory(g, mem.id, { day: '2027-01-01' }, NOW))).toBe('INVALID_INPUT');
    // A photo of the day keeps its day and has no title.
    const d = await daily(g);
    expect(await code(updateMemory(g, d.id, { title: 'x' }, NOW))).toBe('NOT_FOUND');
  });

  it('pages: newest day first, then newest added; no entry twice; a forged cursor is refused', async () => {
    const { g } = await pair();
    const plan: [string, number][] = [
      ['2025-01-01', 0],
      ['2025-06-01', 1],
      ['2025-06-01', 2],
      ['2026-12-01', 3],
      ['2024-03-03', 4],
    ];
    for (const [day, at] of plan) await memory(g, { day, title: `${day}#${at}` }, later(at * MIN));
    const titles: string[] = [];
    let cursor: string | null = null;
    const sizes: number[] = [];
    do {
      const page: MemoriesDTO = await listMemories(g, { cursor, limit: 2 }, later(10 * MIN));
      sizes.push(page.items.length);
      for (const e of page.items) if (e.type === 'memory') titles.push(e.memory.title!);
      cursor = page.nextCursor;
    } while (cursor);
    expect(sizes).toEqual([2, 2, 1]);
    expect(titles).toEqual([
      '2026-12-01#3',
      '2025-06-01#2',
      '2025-06-01#1',
      '2025-01-01#0',
      '2024-03-03#4',
    ]);
    expect(await code(listMemories(g, { cursor: 'nope' }, NOW))).toBe('INVALID_INPUT');
    const forged = Buffer.from('2025-01-01|not-a-date|x').toString('base64url');
    expect(await code(listMemories(g, { cursor: forged }, NOW))).toBe('INVALID_INPUT');
  });

  it('delete: the files follow, even after a storage outage', async () => {
    const { g } = await pair();
    const a = await memory(g);
    const b = await memory(g, {}, later(MIN));
    await drainStoragePurges(); // what was sent for both
    await deleteMemory(g, a.id);
    expect(await code(getMemory(g, a.id, NOW))).toBe('NOT_FOUND');
    expect(await code(deleteMemory(g, a.id))).toBe('NOT_FOUND');
    st.down = true;
    expect(await drainStoragePurges()).toBe(0);
    expect(await testDb.storagePurge.findMany()).toEqual([
      expect.objectContaining({ attempts: 1 }),
    ]);
    st.down = false;
    await deleteMemory(g, b.id);
    // The newer purge (no failure yet) goes first; both clear.
    expect(await drainStoragePurges()).toBe(2);
    expect(st.objects.size).toBe(0);
    expect(await testDb.storagePurge.count()).toBe(0);
  });
});

describeDb('memories: limits and storage', () => {
  it('4 uploads open at once and 40 an hour per person', async () => {
    const { g, m, coupleId } = await pair();
    for (let i = 0; i < MEDIA_LIMITS.openUploads; i++) await createUpload(g, PHOTO, NOW);
    expect(await code(createUpload(g, PHOTO, NOW))).toBe('MEDIA_RATE');
    // The partner has their own allowance.
    expect(await code(createUpload(m, PHOTO, NOW))).toBe('ok');
    // Past their 15 minutes, uploads are no longer open.
    expect(await code(createUpload(g, PHOTO, later(16 * MIN)))).toBe('ok');

    await testDb.mediaUpload.updateMany({ where: { userId: g }, data: { consumedAt: NOW } });
    await testDb.mediaUpload.createMany({
      data: Array.from({ length: MEDIA_LIMITS.uploadsPerHour - 5 }, () => ({
        coupleId,
        userId: g,
        purpose: 'memory',
        kind: 'PHOTO' as const,
        mime: 'image/jpeg',
        bytes: 1,
        thumbBytes: 1,
        expiresAt: NOW,
        consumedAt: NOW,
        createdAt: NOW,
      })),
    });
    expect(await code(createUpload(g, PHOTO, later(20 * MIN)))).toBe('MEDIA_RATE');
    expect(await code(createUpload(g, PHOTO, later(H + 17 * MIN)))).toBe('ok');
  });

  it('the couple quota counts stored files and uploads on their way', async () => {
    vi.stubEnv('NOIDUE_MEDIA_QUOTA_MB', '1'); // 1 048 576 bytes
    const { g, m } = await pair();
    const t = await send(g, { bytes: 600_000, thumbBytes: 100_000 });
    const big = { ...PHOTO, bytes: 300_000, thumbBytes: 100_000 };
    expect(await code(createUpload(m, big, NOW))).toBe('MEDIA_QUOTA');
    await confirmMemory(g, { uploadId: t.uploadId, title: 'x', day: TODAY }, NOW);
    expect(await code(createUpload(m, big, NOW))).toBe('MEDIA_QUOTA');
    expect(await code(createUpload(m, { ...big, bytes: 200_000 }, NOW))).toBe('ok');
    // Deleting gives the room back.
    await deleteMemory(g, t.uploadId);
    expect(await code(createUpload(m, { ...big, bytes: 600_000 }, NOW))).toBe('ok');
  });

  it('a couple past 2 GB is refused calmly (no integer overflow)', async () => {
    const { g, coupleId } = await pair();
    await testDb.memory.createMany({
      data: Array.from({ length: 22 }, (_, i) => ({
        id: `big-${i}`,
        coupleId,
        authorId: g,
        kind: 'VIDEO' as const,
        day: TODAY,
        title: `Video ${i}`,
        mediaKey: `${couplePrefix(coupleId)}m/big-${i}/full.mp4`,
        thumbKey: `${couplePrefix(coupleId)}m/big-${i}/thumb.jpg`,
        mime: 'video/mp4',
        bytes: MEDIA_LIMITS.videoBytes,
      })),
    });
    expect(await code(createUpload(g, PHOTO, NOW))).toBe('MEDIA_QUOTA');
  });

  it('storage down: a calm 503 and nothing lost; without storage the section is off', async () => {
    const { g } = await pair();
    const t = await send(g);
    const input = { uploadId: t.uploadId, title: 'x', day: TODAY };
    st.down = true;
    expect(await code(confirmMemory(g, input, NOW))).toBe('STORAGE_UNAVAILABLE');
    st.down = false;
    expect((await confirmMemory(g, input, NOW)).id).toBe(t.uploadId);

    setStorageForTests(null);
    expect(await code(createUpload(g, PHOTO, NOW))).toBe('STORAGE_NOT_CONFIGURED');
    expect(await listMemories(g, {}, NOW)).toEqual({
      enabled: false,
      today: TODAY,
      daily: { mine: null, partner: null },
      items: [],
      nextCursor: null,
      projects: {},
    });
  });

  it('a slow upload can be confirmed during the grace period, not after', async () => {
    const { g } = await pair();
    const t1 = await send(g);
    const expiry = new Date(t1.expiresAt).getTime();
    const inGrace = new Date(expiry + CONFIRM_GRACE_MS - MIN);
    expect(
      (await confirmMemory(g, { uploadId: t1.uploadId, title: 'x', day: TODAY }, inGrace)).id,
    ).toBe(t1.uploadId);
    const t2 = await send(g);
    const tooLate = new Date(new Date(t2.expiresAt).getTime() + CONFIRM_GRACE_MS);
    expect(
      await code(confirmMemory(g, { uploadId: t2.uploadId, title: 'x', day: TODAY }, tooLate)),
    ).toBe('UPLOAD_EXPIRED');
  });

  it('the cron forgets abandoned uploads and deletes their files, never a memory’s', async () => {
    const { g } = await pair();
    const abandoned = await send(g);
    await createUpload(g, PHOTO, NOW); // nothing ever arrived
    const kept = await memory(g);
    await drainStoragePurges(); // what was sent for the memory
    const expiry = NOW.getTime() + 15 * MIN;
    expect(await purgeExpiredUploads(new Date(expiry + CONFIRM_GRACE_MS))).toBe(0);
    expect(await purgeExpiredUploads(new Date(expiry + CONFIRM_GRACE_MS + 2 * MIN))).toBe(2);
    expect(await drainStoragePurges()).toBe(2);
    expect(keysOf(abandoned.uploadId)).toEqual([]);
    expect(keysOf(kept.id).sort()).toEqual((await shownKeys(kept.id)).sort());
    // Too late to confirm now.
    expect(
      await code(confirmMemory(g, { uploadId: abandoned.uploadId, title: 'x', day: TODAY }, NOW)),
    ).toBe('UPLOAD_NOT_FOUND');
    // Used uploads are forgotten after a day; the memory and its files stay.
    await purgeExpiredUploads(later(25 * H));
    expect(await testDb.mediaUpload.count()).toBe(0);
    expect(await testDb.memory.count()).toBe(1);
    await drainStoragePurges();
    expect(keysOf(kept.id).sort()).toEqual((await shownKeys(kept.id)).sort());
  });
});

describeDb('foto del giorno', () => {
  it('one each: the partner sees it at once; both there, the pair enters the album', async () => {
    const { g, m } = await pair();
    const mine = await daily(g, NOW, '  Il   tramonto ');
    expect(mine).toMatchObject({
      daily: true,
      day: TODAY,
      caption: 'Il tramonto',
      title: null,
      mine: true,
    });

    let seen = await listMemories(m, {}, NOW);
    expect(seen.daily.partner?.id).toBe(mine.id);
    expect(seen.daily.mine).toBeNull();
    expect(seen.items).toEqual([]);
    const pushes = () =>
      testDb.pushJob
        .findMany({
          where: { kind: { in: ['partner_photo', 'photo_saved'] } },
          orderBy: { scheduledAt: 'asc' },
        })
        .then((jobs) => jobs.map((j) => [j.userId, j.kind]));
    expect(await pushes()).toEqual([[m, 'partner_photo']]);

    const his = await daily(m, later(MIN));
    seen = await listMemories(g, {}, later(2 * MIN));
    expect(seen.daily).toMatchObject({ mine: { id: mine.id }, partner: { id: his.id } });
    expect(seen.items).toEqual([
      {
        type: 'daily',
        day: TODAY,
        photos: [expect.objectContaining({ id: mine.id }), expect.objectContaining({ id: his.id })],
      },
    ]);
    expect(await pushes()).toEqual([
      [m, 'partner_photo'],
      [g, 'photo_saved'],
    ]);
    // A second photo the same day is refused before anything is sent.
    expect(await code(createUpload(g, { ...PHOTO, purpose: 'daily' }, later(3 * MIN)))).toBe(
      'DAILY_EXISTS',
    );
  });

  it('two uploads at once: the second photo of the day is refused and its files deleted', async () => {
    const { g } = await pair();
    const a = await send(g, { purpose: 'daily' });
    const b = await send(g, { purpose: 'daily' });
    await confirmDailyPhoto(g, { uploadId: a.uploadId }, NOW);
    expect(await code(confirmDailyPhoto(g, { uploadId: b.uploadId }, NOW))).toBe('DAILY_EXISTS');
    expect(await testDb.memory.count()).toBe(1);
    await drainStoragePurges();
    expect(keysOf(b.uploadId)).toEqual([]);
    expect(keysOf(a.uploadId)).toHaveLength(2);
  });

  it('an upload keeps its purpose', async () => {
    const { g } = await pair();
    const d = await send(g, { purpose: 'daily' });
    expect(
      await code(confirmMemory(g, { uploadId: d.uploadId, title: 'x', day: TODAY }, NOW)),
    ).toBe('UPLOAD_NOT_FOUND');
    const p = await send(g);
    expect(await code(confirmDailyPhoto(g, { uploadId: p.uploadId }, NOW))).toBe(
      'UPLOAD_NOT_FOUND',
    );
  });

  it('the next day: a lone photo leaves the screens, a pair stays; the lone one is exported to its author', async () => {
    const { g, m } = await pair();
    const lone = await daily(g, NOW);
    const D2 = later(24 * H);
    const a = await daily(g, D2);
    const b = await daily(m, new Date(D2.getTime() + MIN));
    const D3 = later(48 * H);
    for (const who of [g, m]) {
      const l = await listMemories(who, {}, D3);
      expect(l.daily).toEqual({ mine: null, partner: null });
      expect(l.items).toEqual([expect.objectContaining({ type: 'daily', day: '2026-12-13' })]);
      expect(await code(getMemory(who, lone.id, D3))).toBe('NOT_FOUND');
    }
    expect((await getMemory(m, a.id, D3)).pair.map((p) => p.id)).toEqual([b.id]);

    const mineExport = await exportData(g, D3);
    const hisExport = await exportData(m, D3);
    expect(mineExport.memories!.map((x) => x.id).sort()).toEqual([lone.id, a.id, b.id].sort());
    expect(hisExport.memories!.map((x) => x.id).sort()).toEqual([a.id, b.id].sort());
    expect(mineExport.memories![0]!.media.url).toContain(`ttl=${MEDIA_LIMITS.exportTtlSeconds}`);
  });

  it('deleting half of a pair takes the other out of the album; posting again brings it back', async () => {
    const { g, m } = await pair();
    const a = await daily(g, NOW);
    const b = await daily(m, NOW);
    await deleteMemory(m, b.id);
    let l = await listMemories(g, {}, NOW);
    expect(l.items).toEqual([]);
    expect(l.daily).toMatchObject({ mine: { id: a.id }, partner: null });
    await daily(m, later(MIN));
    l = await listMemories(g, {}, later(2 * MIN));
    expect(l.items).toHaveLength(1);
    // One notification per person and day, however often it changes.
    expect(await testDb.pushJob.count({ where: { userId: g, kind: 'photo_saved' } })).toBe(1);
  });
});

describeDb('erasing a space deletes its files', () => {
  it('leaving alone erases the space and its files; a closed space keeps them', async () => {
    const { g, m, coupleId } = await pair();
    await memory(g);
    await drainStoragePurges(); // what was sent
    await leaveCouple(m, NOW);
    expect(await testDb.storagePurge.count()).toBe(0);
    await leaveCouple(g, NOW);
    expect((await testDb.storagePurge.findMany()).map((p) => p.prefix)).toEqual([
      couplePrefix(coupleId),
    ]);
    await drainStoragePurges();
    expect(st.objects.size).toBe(0);
  });

  it('a closed space purged after 30 days takes its files; one reopened keeps them', async () => {
    const one = await pair();
    const two = await pair('Sara', 'Luca');
    await memory(one.g);
    await memory(two.g);
    await drainStoragePurges(); // what was sent
    await leaveCouple(one.m, NOW);
    await leaveCouple(two.m, NOW);
    await joinCouple(two.m, two.inviteCode, later(H));
    expect(await purgeClosedCouples(later(31 * 24 * H))).toBe(1);
    expect((await testDb.storagePurge.findMany()).map((p) => p.prefix)).toEqual([
      couplePrefix(one.coupleId),
    ]);
    await drainStoragePurges();
    expect(st.objects.size).toBe(2);
    expect([...st.objects.keys()].every((k) => k.startsWith(couplePrefix(two.coupleId)))).toBe(
      true,
    );
  });

  it('deleting an account erases its space and the space it had left, with their files', async () => {
    const one = await pair();
    await memory(one.g);
    await leaveCouple(one.g, NOW);
    const sara = await makeUser('Sara');
    const second = await createCouple(one.g, later(MIN));
    await joinCouple(sara, second.inviteCode, later(MIN));
    await memory(one.g, {}, later(2 * MIN));
    await drainStoragePurges(); // what was sent
    await deleteAccount(one.g, later(H));
    expect((await testDb.storagePurge.findMany()).map((p) => p.prefix).sort()).toEqual(
      // Their own folder too (profile photo).
      [couplePrefix(one.coupleId), couplePrefix(second.id), userPrefix(one.g)].sort(),
    );
    await drainStoragePurges();
    expect(st.objects.size).toBe(0);
  });

  it('an upload outlives its erased space: files that arrive late go at its expiry', async () => {
    const { g, m } = await pair();
    const t = await createUpload(g, PHOTO, NOW);
    await leaveCouple(m, NOW);
    await leaveCouple(g, later(MIN)); // alone: the space is erased
    await drainStoragePurges();
    // The upload was on its way: its files land after the space's purge.
    st.put(t.file.url, jpegBytes(PHOTO.bytes), 'image/jpeg');
    st.put(t.thumb.url, jpegBytes(PHOTO.thumbBytes), 'image/jpeg');
    expect(st.objects.size).toBe(2);
    expect(await testDb.mediaUpload.count()).toBe(1);
    const expiry = NOW.getTime() + 15 * MIN;
    expect(await purgeExpiredUploads(new Date(expiry + CONFIRM_GRACE_MS + 2 * MIN))).toBe(1);
    await drainStoragePurges();
    expect(st.objects.size).toBe(0);
    expect(await testDb.mediaUpload.count()).toBe(0);
  });
});
