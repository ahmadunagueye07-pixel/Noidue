import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { describeDb, makeUser, testDb } from '@/test-utils/noidue-db';
import { fakeStorage, jpegBytes, type FakeStorage } from '@/test-utils/noidue-storage';
import { deleteAccount, exportData, leaveCouple } from './account';
import { createCouple, joinCouple } from './couple';
import {
  CONFIRM_GRACE_MS,
  confirmMemory,
  createUpload,
  MEDIA_LIMITS,
  purgeExpiredUploads,
  type UploadInput,
} from './memories';
import { getCouplePhotos, removeProfilePhoto, setProfilePhoto } from './profile-photo';
import {
  couplePrefix,
  profilePhotoKeys,
  profilePhotoPrefix,
  profilePhotoUpload,
  setStorageForTests,
  userPrefix,
} from './storage';
import { drainStoragePurges } from './storage-purge';

const NOW = new Date('2026-12-21T11:00:00Z');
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
  return { g, m, coupleId: c.id };
}

const PROFILE: UploadInput = {
  purpose: 'profile',
  kind: 'PHOTO',
  mime: 'image/jpeg',
  bytes: 1_500,
  thumbBytes: 200,
};

/** The phone's part: a link for each file, then both files as signed. */
async function sendPhoto(userId: string, input: Partial<UploadInput> = {}, now = NOW) {
  const u = { ...PROFILE, ...input };
  const t = await createUpload(userId, u, now);
  st.put(t.file.url, jpegBytes(u.bytes), u.mime);
  st.put(t.thumb.url, jpegBytes(u.thumbBytes), 'image/jpeg');
  return t;
}

/** A photo sent and kept: its id, « <upload>.<copy> ». */
async function newPhoto(userId: string, now = NOW) {
  const t = await sendPhoto(userId, {}, now);
  const id = (await setProfilePhoto(userId, t.uploadId, now)).me?.id;
  if (!id) throw new Error('no photo');
  return id;
}

const keysUnder = (prefix: string) => [...st.objects.keys()].filter((k) => k.startsWith(prefix));
/** The folder of a photo's upload: what was sent and every copy. */
const photoFolder = (userId: string, photoId: string) =>
  profilePhotoPrefix(userId, profilePhotoUpload(photoId));
/** The two files a photo shows. */
const shownKeys = (userId: string, photoId: string) => {
  const k = profilePhotoKeys(userId, photoId);
  return [k.mediaKey, k.thumbKey].sort();
};

describeDb('profile photo', () => {
  it('each partner adds their own; both see both, signed for an hour', async () => {
    const { g, m } = await pair();
    expect(await getCouplePhotos(g)).toEqual({ enabled: true, me: null, partner: null });

    const t = await sendPhoto(g);
    // The phone sends to the person's own folder, in the upload's, under in/.
    expect(keysUnder(userPrefix(g)).sort()).toEqual([
      `${profilePhotoPrefix(g, t.uploadId)}in/full.jpg`,
      `${profilePhotoPrefix(g, t.uploadId)}in/thumb.jpg`,
    ]);
    const mine = await setProfilePhoto(g, t.uploadId, NOW);
    // What is shown is the server's own checked copy, « <upload>.<copy> ».
    const id = mine.me?.id ?? '';
    expect(id).toMatch(new RegExp(`^${t.uploadId}\\.[0-9a-f]{16}$`));
    expect(profilePhotoUpload(id)).toBe(t.uploadId);
    const [full, thumb] = [profilePhotoKeys(g, id).mediaKey, profilePhotoKeys(g, id).thumbKey];
    expect(full.startsWith(profilePhotoPrefix(g, t.uploadId))).toBe(true);
    expect(full).not.toContain('/in/');
    expect(mine.me).toEqual({
      id,
      url: expect.stringContaining(encodeURIComponent(full)),
      thumbUrl: expect.stringContaining(encodeURIComponent(thumb)),
    });
    expect(mine.me?.url).toContain(`ttl=${MEDIA_LIMITS.readTtlSeconds}`);
    expect(mine.partner).toBeNull();
    // What was sent goes; the copy stays.
    expect(await drainStoragePurges()).toBe(1);
    expect(keysUnder(userPrefix(g)).sort()).toEqual(shownKeys(g, id));

    const seen = await getCouplePhotos(m);
    expect(seen.partner?.id).toBe(id);
    expect(seen.me).toBeNull();

    const his = await newPhoto(m);
    expect((await getCouplePhotos(g)).partner?.id).toBe(his);
    expect((await getCouplePhotos(m)).me?.id).toBe(his);
  });

  it('can be set while waiting for the partner, who sees it on joining', async () => {
    const g = await makeUser('Giulia');
    const c = await createCouple(g, NOW);
    const photo = await newPhoto(g);
    expect((await getCouplePhotos(g)).me?.id).toBe(photo);
    const m = await makeUser('Marco');
    await joinCouple(m, c.inviteCode, later(MIN));
    expect((await getCouplePhotos(m)).partner?.id).toBe(photo);
  });

  it('nobody outside the space sees it: another couple, or a partner who left', async () => {
    const { g, m } = await pair();
    const photo = await newPhoto(g);
    const other = await pair('Sara', 'Luca');
    expect(await getCouplePhotos(other.g)).toEqual({ enabled: true, me: null, partner: null });

    await leaveCouple(m, later(MIN));
    // The one who stayed keeps their own photo; the one who left sees no one.
    expect((await getCouplePhotos(g)).me?.id).toBe(photo);
    expect((await getCouplePhotos(g)).partner).toBeNull();
    expect((await getCouplePhotos(m)).partner).toBeNull();
  });

  it('a new photo replaces the old one, whose files go', async () => {
    const { g } = await pair();
    const first = await newPhoto(g);
    const second = await newPhoto(g, later(MIN));
    expect((await getCouplePhotos(g)).me?.id).toBe(second);
    // What was sent for each, and the first photo's whole folder.
    expect(await drainStoragePurges()).toBe(3);
    expect(keysUnder(photoFolder(g, first))).toEqual([]);
    expect(keysUnder(userPrefix(g)).sort()).toEqual(shownKeys(g, second));
  });

  it('removing it deletes the files; removing nothing is harmless', async () => {
    const { g, m } = await pair();
    const photo = await newPhoto(g);
    expect(await removeProfilePhoto(g)).toEqual({ enabled: true, me: null, partner: null });
    expect((await getCouplePhotos(m)).partner).toBeNull();
    await drainStoragePurges();
    expect(keysUnder(photoFolder(g, photo))).toEqual([]);
    expect(await removeProfilePhoto(g)).toEqual({ enabled: true, me: null, partner: null });
    expect(await testDb.storagePurge.count()).toBe(0);
  });

  it('a confirmation sent twice keeps one photo; an old one cannot come back', async () => {
    const { g } = await pair();
    const t = await sendPhoto(g);
    const [a, b] = await Promise.all([
      setProfilePhoto(g, t.uploadId, NOW),
      setProfilePhoto(g, t.uploadId, NOW),
    ]);
    expect(profilePhotoUpload(a.me?.id ?? '')).toBe(t.uploadId);
    expect(b.me?.id).toBe(a.me?.id);
    // A second copy, if one was made, goes with what was sent.
    await drainStoragePurges();
    expect(keysUnder(userPrefix(g)).sort()).toEqual(shownKeys(g, a.me?.id ?? ''));

    await newPhoto(g, later(MIN));
    expect(await code(setProfilePhoto(g, t.uploadId, later(2 * MIN)))).toBe('UPLOAD_NOT_FOUND');
  });

  it('two new photos at once: one wins, the files of the other go', async () => {
    const { g } = await pair();
    const one = await sendPhoto(g);
    const two = await sendPhoto(g);
    await Promise.allSettled([
      setProfilePhoto(g, one.uploadId, NOW),
      setProfilePhoto(g, two.uploadId, NOW),
    ]);
    const kept = (await getCouplePhotos(g)).me?.id ?? '';
    expect([one.uploadId, two.uploadId]).toContain(profilePhotoUpload(kept));
    await drainStoragePurges();
    expect(keysUnder(userPrefix(g)).sort()).toEqual(shownKeys(g, kept));
  });

  it('only my own profile upload: not my partner’s, not a memory’s', async () => {
    const { g, m } = await pair();
    const hers = await sendPhoto(g);
    expect(await code(setProfilePhoto(m, hers.uploadId, NOW))).toBe('UPLOAD_NOT_FOUND');
    const memory = await sendPhoto(g, { purpose: 'memory' });
    expect(await code(setProfilePhoto(g, memory.uploadId, NOW))).toBe('UPLOAD_NOT_FOUND');
    // Nor the other way round.
    expect(
      await code(confirmMemory(g, { uploadId: hers.uploadId, title: 'x', day: '2026-12-20' }, NOW)),
    ).toBe('UPLOAD_NOT_FOUND');
    expect((await getCouplePhotos(g)).me).toBeNull();
  });

  it('refuses what the app may not send', async () => {
    const { g } = await pair();
    for (const bad of [
      { kind: 'VIDEO' as const, mime: 'video/mp4' },
      { mime: 'video/mp4' },
      { bytes: MEDIA_LIMITS.profileBytes + 1 },
      { bytes: 0 },
      { thumbBytes: MEDIA_LIMITS.thumbBytes + 1 },
    ])
      expect(await code(createUpload(g, { ...PROFILE, ...bad }, NOW))).toBe('INVALID_INPUT');
    expect(await code(createUpload(g, { ...PROFILE, bytes: MEDIA_LIMITS.profileBytes }, NOW))).toBe(
      'ok',
    );
    // Someone in no space at all.
    const alone = await makeUser('Sola');
    expect(await code(createUpload(alone, PROFILE, NOW))).toBe('NO_COUPLE');
  });

  it('checks the files before keeping them: missing, fake, late', async () => {
    const { g } = await pair();
    const t = await createUpload(g, PROFILE, NOW);
    expect(await code(setProfilePhoto(g, t.uploadId, NOW))).toBe('UPLOAD_INCOMPLETE');
    // Not a JPEG: refused once, its files deleted, the upload used up.
    st.put(t.file.url, new Uint8Array(PROFILE.bytes), 'image/jpeg');
    st.put(t.thumb.url, jpegBytes(PROFILE.thumbBytes), 'image/jpeg');
    expect(await code(setProfilePhoto(g, t.uploadId, NOW))).toBe('MEDIA_INVALID');
    await drainStoragePurges();
    expect(keysUnder(profilePhotoPrefix(g, t.uploadId))).toEqual([]);
    expect(await code(setProfilePhoto(g, t.uploadId, NOW))).toBe('UPLOAD_NOT_FOUND');

    const slow = await sendPhoto(g);
    const tooLate = new Date(new Date(slow.expiresAt).getTime() + CONFIRM_GRACE_MS);
    expect(await code(setProfilePhoto(g, slow.uploadId, tooLate))).toBe('UPLOAD_EXPIRED');
    expect((await getCouplePhotos(g)).me).toBeNull();
  });

  it('a full album does not stop a profile photo; the upload limits still apply', async () => {
    vi.stubEnv('NOIDUE_MEDIA_QUOTA_MB', '0.001');
    const { g } = await pair();
    expect(await code(createUpload(g, { ...PROFILE, purpose: 'memory', bytes: 2_000 }, NOW))).toBe(
      'MEDIA_QUOTA',
    );
    expect(await code(createUpload(g, PROFILE, NOW))).toBe('ok');
    for (let i = 0; i < MEDIA_LIMITS.openUploads - 1; i++) await createUpload(g, PROFILE, NOW);
    expect(await code(createUpload(g, PROFILE, NOW))).toBe('MEDIA_RATE');
  });

  it('the cron deletes the files of an abandoned photo, never the current one', async () => {
    const { g } = await pair();
    const kept = await newPhoto(g);
    const abandoned = await sendPhoto(g);
    const expiry = NOW.getTime() + 15 * MIN;
    expect(await purgeExpiredUploads(new Date(expiry + CONFIRM_GRACE_MS + 2 * MIN))).toBe(1);
    await drainStoragePurges();
    expect(keysUnder(profilePhotoPrefix(g, abandoned.uploadId))).toEqual([]);
    expect(keysUnder(userPrefix(g)).sort()).toEqual(shownKeys(g, kept));
    // The next day the used upload is forgotten; the photo stays.
    await purgeExpiredUploads(later(25 * H));
    expect(await testDb.mediaUpload.count()).toBe(0);
    await drainStoragePurges();
    expect(keysUnder(userPrefix(g)).sort()).toEqual(shownKeys(g, kept));
  });

  it('a photo sent again through its link after the check never shows, and goes the next day', async () => {
    const { g, m } = await pair();
    const t = await sendPhoto(g);
    const id = (await setProfilePhoto(g, t.uploadId, NOW)).me?.id ?? '';
    await drainStoragePurges();
    const shown = profilePhotoKeys(g, id).mediaKey;
    const before = st.objects.get(shown)?.data.slice();
    // The link still works a few minutes: other bytes, same size and type.
    st.put(t.file.url, new Uint8Array(PROFILE.bytes), 'image/jpeg');
    st.put(t.thumb.url, new Uint8Array(PROFILE.thumbBytes), 'image/jpeg');
    expect((await setProfilePhoto(g, t.uploadId, later(MIN))).me?.id).toBe(id);
    expect(st.objects.get(shown)?.data).toEqual(before);
    expect((await getCouplePhotos(m)).partner?.url).toContain(encodeURIComponent(shown));
    await purgeExpiredUploads(later(25 * H));
    await drainStoragePurges();
    expect(keysUnder(userPrefix(g)).sort()).toEqual(shownKeys(g, id));
  });

  it('a photo left on its way in a waiting space erased on joining another: its files still go', async () => {
    const g = await makeUser('Giulia');
    await createCouple(g, NOW); // waiting for a partner
    const t = await sendPhoto(g); // never confirmed
    const m = await makeUser('Marco');
    const theirs = await createCouple(m, NOW);
    await joinCouple(g, theirs.inviteCode, later(MIN)); // the waiting space is erased
    expect(await testDb.mediaUpload.count()).toBe(1);
    const expiry = new Date(t.expiresAt).getTime();
    expect(await purgeExpiredUploads(new Date(expiry + CONFIRM_GRACE_MS + 2 * MIN))).toBe(1);
    await drainStoragePurges();
    expect(keysUnder(userPrefix(g))).toEqual([]);
  });

  it('a photo on its way when the account goes: files that arrive late go at its expiry', async () => {
    const { g } = await pair();
    const t = await createUpload(g, PROFILE, NOW);
    await deleteAccount(g, later(MIN));
    await drainStoragePurges();
    st.put(t.file.url, jpegBytes(PROFILE.bytes), 'image/jpeg');
    st.put(t.thumb.url, jpegBytes(PROFILE.thumbBytes), 'image/jpeg');
    expect(keysUnder(userPrefix(g))).toHaveLength(2);
    const expiry = new Date(t.expiresAt).getTime();
    expect(await purgeExpiredUploads(new Date(expiry + CONFIRM_GRACE_MS + 2 * MIN))).toBe(1);
    await drainStoragePurges();
    expect(st.objects.size).toBe(0);
  });

  it('storage down: a calm 503; storage off: no photos, nothing to add', async () => {
    const { g } = await pair();
    const t = await sendPhoto(g);
    st.down = true;
    expect(await code(setProfilePhoto(g, t.uploadId, NOW))).toBe('STORAGE_UNAVAILABLE');
    st.down = false;
    await setProfilePhoto(g, t.uploadId, NOW);
    setStorageForTests(null);
    expect(await getCouplePhotos(g)).toEqual({ enabled: false, me: null, partner: null });
    expect(await code(createUpload(g, PROFILE, NOW))).toBe('STORAGE_NOT_CONFIGURED');
    expect(await code(setProfilePhoto(g, t.uploadId, NOW))).toBe('STORAGE_NOT_CONFIGURED');
  });

  it('leaving the space keeps one’s photo; a new partner sees it', async () => {
    const { g, m } = await pair();
    const photo = await newPhoto(m);
    await leaveCouple(m, later(MIN));
    const sara = await makeUser('Sara');
    const next = await createCouple(m, later(2 * MIN));
    await joinCouple(sara, next.inviteCode, later(2 * MIN));
    expect((await getCouplePhotos(sara)).partner?.id).toBe(photo);
    expect((await getCouplePhotos(g)).partner).toBeNull();
  });

  it('deleting the account deletes the photo, and any file left in the person’s folder', async () => {
    const { g, m, coupleId } = await pair();
    await newPhoto(g);
    await sendPhoto(g); // on its way, never confirmed
    const his = await newPhoto(m);
    await drainStoragePurges(); // what was sent for both photos
    await deleteAccount(g, later(H));
    expect((await testDb.storagePurge.findMany()).map((p) => p.prefix).sort()).toEqual(
      [couplePrefix(coupleId), userPrefix(g)].sort(),
    );
    await drainStoragePurges();
    expect(keysUnder(userPrefix(g))).toEqual([]);
    // The partner's own photo stays theirs.
    expect(keysUnder(userPrefix(m)).sort()).toEqual(shownKeys(m, his));
  });

  it('the export carries my own photo, not my partner’s', async () => {
    const { g, m } = await pair();
    const photo = await newPhoto(g);
    await newPhoto(m);
    const data = await exportData(g, later(MIN));
    expect(data.me.photo?.url).toContain(encodeURIComponent(profilePhotoKeys(g, photo).mediaKey));
    expect(data.me.photo?.url).toContain(`ttl=${MEDIA_LIMITS.exportTtlSeconds}`);
    expect(JSON.stringify(data)).not.toContain(encodeURIComponent(userPrefix(m)));
    expect((await exportData(m, later(MIN))).me.photo?.url).toContain(
      encodeURIComponent(userPrefix(m)),
    );
    // No photo, no line.
    await removeProfilePhoto(g);
    expect((await exportData(g, later(MIN))).me).not.toHaveProperty('photo');
  });
});
