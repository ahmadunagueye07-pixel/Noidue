// I vostri ricordi : photos et courtes vidéos du couple, la foto del giorno,
// les photos liées aux projets. Le même envoi sert aussi à la photo de profil
// de chacun (profile-photo.ts), rangée dans le dossier de la personne.
//
// Envoi en deux temps : `createUpload` réserve une place et signe deux PUT
// (fichier + vignette) ; l'app envoie les fichiers au stockage ; `confirm…`
// les copie dans un dossier du serveur et vérifie cette copie (taille et type
// exacts, premiers octets) avant de créer la ligne : seule la copie vérifiée
// est montrée, un fichier renvoyé ensuite par le même lien n'atteint personne.
// Seul l'auteur modifie ou supprime ; toute lecture passe par l'espace du
// couple (un id d'un autre couple répond 404).
import { randomBytes } from 'node:crypto';
import 'server-only';
import { Prisma, type Memory, type MediaUpload, type MemoryKind } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import { CoupleError, loadCoupleContext, type CoupleContext } from './couple';
import { coupleDay, isCalendarDate, localTime } from './day';
import { isJpeg, isVideoContainer } from './media-sniff';
import { enqueuePush } from './push';
import {
  checkedKeys,
  checkedPrefix,
  incomingKeys,
  incomingPrefix,
  memoryPrefix,
  profilePhotoPrefix,
  storage,
  type MediaExt,
  type MediaKeys,
  type MediaStorage,
} from './storage';
import { enqueuePurge, enqueuePurges } from './storage-purge';
import type {
  AlbumEntryDTO,
  MemoriesDTO,
  MemoryDetailDTO,
  MemoryDTO,
  ProjectPhotosDTO,
} from './types';

export const MEDIA_LIMITS = {
  photoBytes: 15 * 1024 * 1024,
  /** A profile photo: a square of 1024 px at most, prepared on the phone. */
  profileBytes: 3 * 1024 * 1024,
  videoBytes: 100 * 1024 * 1024,
  thumbBytes: 1024 * 1024,
  videoMs: 60_000,
  title: 60,
  place: 60,
  caption: 140,
  uploadTtlSeconds: 15 * 60,
  readTtlSeconds: 60 * 60,
  exportTtlSeconds: 7 * 24 * 60 * 60,
  uploadsPerHour: 40,
  openUploads: 4,
  pageSize: 30,
  firstDay: '1950-01-01',
} as const;

const DEFAULT_QUOTA_MB = 2048;

/**
 * A signed URL must be *started* within 15 minutes; a long video on a slow
 * network may finish later. Its confirmation stays possible this long after,
 * and the files of an unconfirmed upload are only deleted past it.
 */
export const CONFIRM_GRACE_MS = 30 * 60_000;

export type MediaErrorCode =
  | 'STORAGE_NOT_CONFIGURED'
  | 'STORAGE_UNAVAILABLE'
  | 'MEDIA_QUOTA'
  | 'MEDIA_RATE'
  | 'UPLOAD_NOT_FOUND'
  | 'UPLOAD_EXPIRED'
  | 'UPLOAD_INCOMPLETE'
  | 'MEDIA_INVALID'
  | 'DAILY_EXISTS'
  | 'INVALID_INPUT'
  | 'NOT_FOUND';

export const MEDIA_ERROR_STATUS: Record<MediaErrorCode, number> = {
  STORAGE_NOT_CONFIGURED: 503,
  STORAGE_UNAVAILABLE: 503,
  MEDIA_QUOTA: 409,
  MEDIA_RATE: 429,
  UPLOAD_NOT_FOUND: 404,
  UPLOAD_EXPIRED: 410,
  UPLOAD_INCOMPLETE: 409,
  MEDIA_INVALID: 422,
  DAILY_EXISTS: 409,
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
};

export class MediaError extends Error {
  constructor(public readonly code: MediaErrorCode) {
    super(code);
  }
}

const EXT: Record<string, MediaExt> = {
  'image/jpeg': 'jpg',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};

function quotaBytes(): number {
  const mb = Number(process.env.NOIDUE_MEDIA_QUOTA_MB);
  return (Number.isFinite(mb) && mb > 0 ? mb : DEFAULT_QUOTA_MB) * 1024 * 1024;
}

/** The storage, or a calm 503 STORAGE_NOT_CONFIGURED. */
export function needStorage(): MediaStorage {
  const st = storage();
  if (!st) throw new MediaError('STORAGE_NOT_CONFIGURED');
  return st;
}

/** Storage calls fail calmly (503), never as a server crash. */
export async function io<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch {
    throw new MediaError('STORAGE_UNAVAILABLE');
  }
}

/** One line, inner spaces collapsed; `null` when empty. */
function line(v: string | null | undefined, max: number): string | null {
  if (v == null) return null;
  const t = v.replace(/\s+/g, ' ').trim();
  if (t.length > max) throw new MediaError('INVALID_INPUT');
  return t || null;
}

/** Two memory writes of one couple never interleave (quota, photo of the day). */
async function lockCouple(tx: Prisma.TransactionClient, coupleId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`memories:${coupleId}`}))`;
}

// ── Envoi ──────────────────────────────────────────────────────────────────

export interface UploadInput {
  /** `profile`: the person's own photo (profile-photo.ts), in their own folder. */
  purpose: 'memory' | 'daily' | 'profile';
  kind: MemoryKind;
  mime: string;
  bytes: number;
  thumbBytes: number;
}

export interface UploadTicket {
  uploadId: string;
  expiresAt: string;
  file: { url: string; mime: string; bytes: number };
  thumb: { url: string; mime: 'image/jpeg'; bytes: number };
}

function checkUpload(input: UploadInput): void {
  const max =
    input.purpose === 'profile'
      ? MEDIA_LIMITS.profileBytes
      : input.kind === 'PHOTO'
        ? MEDIA_LIMITS.photoBytes
        : MEDIA_LIMITS.videoBytes;
  const typeOk =
    input.kind === 'PHOTO'
      ? input.mime === 'image/jpeg'
      : input.mime === 'video/mp4' || input.mime === 'video/quicktime';
  if (
    !typeOk ||
    (input.purpose !== 'memory' && input.kind !== 'PHOTO') ||
    !Number.isInteger(input.bytes) ||
    input.bytes < 1 ||
    input.bytes > max ||
    !Number.isInteger(input.thumbBytes) ||
    input.thumbBytes < 1 ||
    input.thumbBytes > MEDIA_LIMITS.thumbBytes
  )
    throw new MediaError('INVALID_INPUT');
}

/** The space a person is in, whatever its state (waiting, complete, closed). */
async function spaceOf(userId: string): Promise<string> {
  const member = await prisma.coupleMember.findUnique({
    where: { userId },
    select: { coupleId: true },
  });
  if (!member) throw new CoupleError('NO_COUPLE');
  return member.coupleId;
}

/** Stored files and uploads on their way must stay under the couple's quota. */
async function checkQuota(
  tx: Prisma.TransactionClient,
  coupleId: string,
  input: UploadInput,
  now: Date,
): Promise<void> {
  const [stored, pending] = await Promise.all([
    tx.memory.aggregate({ where: { coupleId }, _sum: { bytes: true } }),
    tx.mediaUpload.aggregate({
      where: {
        coupleId,
        consumedAt: null,
        expiresAt: { gt: new Date(now.getTime() - CONFIRM_GRACE_MS) },
      },
      _sum: { bytes: true, thumbBytes: true },
    }),
  ]);
  const used =
    (stored._sum.bytes ?? 0) + (pending._sum.bytes ?? 0) + (pending._sum.thumbBytes ?? 0);
  if (used + input.bytes + input.thumbBytes > quotaBytes()) throw new MediaError('MEDIA_QUOTA');
}

type UploadPlace = Pick<MediaUpload, 'id' | 'coupleId' | 'userId' | 'purpose' | 'mime'>;

/**
 * An upload's own folder: in the couple's folder (a memory, named after the
 * upload), or in the person's own (profile). Everything made of the upload
 * lives there, and goes with it.
 */
function uploadPrefix(u: UploadPlace): string {
  return u.purpose === 'profile'
    ? profilePhotoPrefix(u.userId, u.id)
    : memoryPrefix(u.coupleId, u.id);
}

function uploadExt(u: UploadPlace): MediaExt {
  return EXT[u.mime] ?? 'jpg';
}

/** Where the phone sends an upload's two files (signed links, reusable until they expire). */
function uploadKeys(u: UploadPlace): MediaKeys {
  return incomingKeys(uploadPrefix(u), uploadExt(u));
}

export async function createUpload(
  userId: string,
  input: UploadInput,
  now = new Date(),
): Promise<UploadTicket> {
  checkUpload(input);
  const st = needStorage();
  // A profile photo is the person's own: any space will do (waiting, closed).
  const ctx = input.purpose === 'profile' ? null : await loadCoupleContext(userId);
  const coupleId = ctx ? ctx.couple.id : await spaceOf(userId);
  const dailyDay = ctx && input.purpose === 'daily' ? coupleDay(now, ctx.couple.timezone) : null;
  const upload = await prisma.$transaction(async (tx) => {
    await lockCouple(tx, coupleId);
    const [lastHour, open] = await Promise.all([
      tx.mediaUpload.count({
        where: { userId, createdAt: { gt: new Date(now.getTime() - 3_600_000) } },
      }),
      tx.mediaUpload.count({ where: { userId, consumedAt: null, expiresAt: { gt: now } } }),
    ]);
    if (lastHour >= MEDIA_LIMITS.uploadsPerHour || open >= MEDIA_LIMITS.openUploads)
      throw new MediaError('MEDIA_RATE');
    if (dailyDay) {
      const posted = await tx.memory.findFirst({
        where: { coupleId, authorId: userId, dailyDay },
        select: { id: true },
      });
      if (posted) throw new MediaError('DAILY_EXISTS');
    }
    // The album's quota: a full album never stops a profile photo.
    if (ctx) await checkQuota(tx, coupleId, input, now);
    return tx.mediaUpload.create({
      data: {
        coupleId,
        userId,
        purpose: input.purpose,
        kind: input.kind,
        mime: input.mime,
        bytes: input.bytes,
        thumbBytes: input.thumbBytes,
        expiresAt: new Date(now.getTime() + MEDIA_LIMITS.uploadTtlSeconds * 1000),
        createdAt: now,
      },
    });
  });
  const { mediaKey, thumbKey } = uploadKeys(upload);
  const ttl = MEDIA_LIMITS.uploadTtlSeconds;
  const [fileUrl, thumbUrl] = await io(() =>
    Promise.all([
      st.presignPut(mediaKey, input.mime, input.bytes, ttl),
      st.presignPut(thumbKey, 'image/jpeg', input.thumbBytes, ttl),
    ]),
  );
  return {
    uploadId: upload.id,
    expiresAt: upload.expiresAt.toISOString(),
    file: { url: fileUrl, mime: input.mime, bytes: input.bytes },
    thumb: { url: thumbUrl, mime: 'image/jpeg', bytes: input.thumbBytes },
  };
}

/** The copy of what the phone sent must be exactly what it announced, down to the first bytes. */
async function verifyFiles(
  st: MediaStorage,
  u: MediaUpload,
  { mediaKey, thumbKey }: MediaKeys,
): Promise<'ok' | 'missing' | 'invalid'> {
  const [file, thumb] = await io(() => Promise.all([st.head(mediaKey), st.head(thumbKey)]));
  if (!file || !thumb) return 'missing';
  if (
    file.bytes !== u.bytes ||
    file.mime !== u.mime ||
    thumb.bytes !== u.thumbBytes ||
    thumb.mime !== 'image/jpeg'
  )
    return 'invalid';
  const [head, thumbHead] = await io(() =>
    Promise.all([st.firstBytes(mediaKey, 32), st.firstBytes(thumbKey, 32)]),
  );
  const fileOk = u.kind === 'PHOTO' ? isJpeg(head) : isVideoContainer(head);
  return fileOk && isJpeg(thumbHead) ? 'ok' : 'invalid';
}

/**
 * The upload of `userId` in their current space, still usable. A second
 * confirmation of the same upload finds the memory it already created.
 */
async function takeUpload(
  ctx: CoupleContext,
  uploadId: string,
  purpose: UploadInput['purpose'],
  now: Date,
): Promise<{ upload: MediaUpload; done: Memory; files: null } | Taken> {
  const upload = await prisma.mediaUpload.findFirst({
    where: { id: uploadId, userId: ctx.userId, coupleId: ctx.couple.id, purpose },
  });
  if (!upload) throw new MediaError('UPLOAD_NOT_FOUND');
  if (upload.consumedAt) {
    const done = await prisma.memory.findFirst({
      where: { id: upload.id, coupleId: ctx.couple.id },
    });
    if (!done) throw new MediaError('UPLOAD_NOT_FOUND');
    return { upload, done, files: null };
  }
  return { upload, done: null, files: await checkUploadedFiles(upload, now) };
}

interface Taken {
  upload: MediaUpload;
  done: null;
  files: CheckedFiles;
}

/** The server's checked copy of an upload: the only files ever shown. */
export interface CheckedFiles extends MediaKeys {
  copyId: string;
  /** The copy's folder, deleted if another confirmation of the upload wins. */
  copyPrefix: string;
  /** What the phone sent, deleted once the upload is used. */
  incomingPrefix: string;
}

/**
 * An upload not used yet, still within its time: its files are copied where
 * no upload link reaches (each confirmation its own copy), and the copy must
 * be exactly what was announced. Other files (another type, other bytes) are
 * refused once and deleted, and the upload is used up.
 */
export async function checkUploadedFiles(upload: MediaUpload, now: Date): Promise<CheckedFiles> {
  if (upload.expiresAt.getTime() + CONFIRM_GRACE_MS <= now.getTime())
    throw new MediaError('UPLOAD_EXPIRED');
  const st = needStorage();
  const folder = uploadPrefix(upload);
  const copyId = randomBytes(8).toString('hex');
  const sent = uploadKeys(upload);
  const copy = checkedKeys(folder, copyId, uploadExt(upload));
  // Both files first (the phone can only add them): no copy is made in vain.
  const there = await io(() => Promise.all([st.head(sent.mediaKey), st.head(sent.thumbKey)]));
  if (!there[0] || !there[1]) throw new MediaError('UPLOAD_INCOMPLETE');
  const [file, thumb] = await io(() =>
    Promise.all([st.copy(sent.mediaKey, copy.mediaKey), st.copy(sent.thumbKey, copy.thumbKey)]),
  );
  const check = file && thumb ? await verifyFiles(st, upload, copy) : 'missing';
  if (check === 'missing') throw new MediaError('UPLOAD_INCOMPLETE');
  if (check === 'invalid') {
    await prisma.$transaction(async (tx) => {
      if (await consumeUpload(tx, upload.id, now)) await enqueuePurge(tx, folder);
    });
    throw new MediaError('MEDIA_INVALID');
  }
  return {
    ...copy,
    copyId,
    copyPrefix: checkedPrefix(folder, copyId),
    incomingPrefix: incomingPrefix(folder),
  };
}

/** Marks the upload used, exactly once; false when another call got there first. */
export async function consumeUpload(
  tx: Prisma.TransactionClient,
  id: string,
  now: Date,
): Promise<boolean> {
  const r = await tx.mediaUpload.updateMany({
    where: { id, consumedAt: null },
    data: { consumedAt: now },
  });
  return r.count === 1;
}

export interface MediaMeta {
  width?: number | null | undefined;
  height?: number | null | undefined;
  durationMs?: number | null | undefined;
}

function meta(m: MediaMeta, kind: MemoryKind) {
  const dim = (v: number | null | undefined) =>
    v != null && Number.isInteger(v) && v > 0 && v <= 20_000 ? v : null;
  const ms = m.durationMs;
  return {
    width: dim(m.width),
    height: dim(m.height),
    durationMs:
      kind === 'VIDEO' && ms != null && Number.isInteger(ms) && ms > 0
        ? Math.min(ms, MEDIA_LIMITS.videoMs + 1_000)
        : null,
  };
}

export interface MemoryInput extends MediaMeta {
  uploadId: string;
  title: string;
  place?: string | null | undefined;
  day: string;
  projectId?: string | null | undefined;
}

async function checkProject(coupleId: string, projectId: string | null): Promise<void> {
  if (!projectId) return;
  const p = await prisma.lifeProject.findFirst({ where: { id: projectId, coupleId } });
  if (!p) throw new MediaError('NOT_FOUND');
}

function checkDay(day: string, today: string): void {
  if (!isCalendarDate(day) || day < MEDIA_LIMITS.firstDay || day > today)
    throw new MediaError('INVALID_INPUT');
}

/** « Aggiungi un ricordo »: a photo or a video, with its title, place and date. */
export async function confirmMemory(
  userId: string,
  input: MemoryInput,
  now = new Date(),
): Promise<MemoryDTO> {
  const ctx = await loadCoupleContext(userId);
  const today = coupleDay(now, ctx.couple.timezone);
  const title = line(input.title, MEDIA_LIMITS.title);
  if (!title) throw new MediaError('INVALID_INPUT');
  const place = line(input.place, MEDIA_LIMITS.place);
  checkDay(input.day, today);
  const projectId = input.projectId ?? null;
  await checkProject(ctx.couple.id, projectId);

  const taken = await takeUpload(ctx, input.uploadId, 'memory', now);
  if (taken.done) return toDTO(needStorage(), taken.done, viewer(ctx), MEDIA_LIMITS.readTtlSeconds);
  const { upload, files } = taken;
  const row = await prisma.$transaction(async (tx) => {
    if (!(await consumeUpload(tx, upload.id, now))) {
      // Another confirmation got there first: this copy is not the one shown.
      await enqueuePurge(tx, files.copyPrefix);
      return null;
    }
    await enqueuePurge(tx, files.incomingPrefix);
    return tx.memory.create({
      data: {
        id: upload.id,
        coupleId: upload.coupleId,
        authorId: userId,
        kind: upload.kind,
        day: input.day,
        title,
        place,
        projectId,
        mediaKey: files.mediaKey,
        thumbKey: files.thumbKey,
        mime: upload.mime,
        bytes: upload.bytes + upload.thumbBytes,
        ...meta(input, upload.kind),
        createdAt: now,
      },
    });
  });
  const memory =
    row ?? (await prisma.memory.findFirst({ where: { id: upload.id, coupleId: ctx.couple.id } }));
  if (!memory) throw new MediaError('UPLOAD_NOT_FOUND');
  return toDTO(needStorage(), memory, viewer(ctx), MEDIA_LIMITS.readTtlSeconds);
}

export interface DailyInput extends MediaMeta {
  uploadId: string;
  caption?: string | null | undefined;
}

/**
 * « Aggiungi la tua »: today's photo. The partner sees it at once; when both
 * photos are there, the first one enters the album and carries the pair.
 */
export async function confirmDailyPhoto(
  userId: string,
  input: DailyInput,
  now = new Date(),
): Promise<MemoryDTO> {
  const ctx = await loadCoupleContext(userId);
  const coupleId = ctx.couple.id;
  const today = coupleDay(now, ctx.couple.timezone);
  const caption = line(input.caption, MEDIA_LIMITS.caption);
  const taken = await takeUpload(ctx, input.uploadId, 'daily', now);
  if (taken.done) return toDTO(needStorage(), taken.done, viewer(ctx), MEDIA_LIMITS.readTtlSeconds);
  const { upload, files } = taken;
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });

  const row = await prisma.$transaction(async (tx) => {
    await lockCouple(tx, coupleId);
    if (!(await consumeUpload(tx, upload.id, now))) {
      // Another confirmation got there first: this copy is not the one shown.
      await enqueuePurge(tx, files.copyPrefix);
      return null;
    }
    const mine = await tx.memory.findFirst({
      where: { coupleId, authorId: userId, dailyDay: today },
      select: { id: true },
    });
    if (mine) {
      // One photo a day: this second file goes away (committed, then refused).
      await enqueuePurge(tx, memoryPrefix(coupleId, upload.id));
      return 'exists' as const;
    }
    await enqueuePurge(tx, files.incomingPrefix);
    const partner = await tx.memory.findFirst({
      where: { coupleId, authorId: ctx.partnerId, dailyDay: today },
      select: { id: true },
    });
    const created = await tx.memory.create({
      data: {
        id: upload.id,
        coupleId,
        authorId: userId,
        kind: 'PHOTO',
        day: today,
        dailyDay: today,
        inAlbum: false,
        caption,
        mediaKey: files.mediaKey,
        thumbKey: files.thumbKey,
        mime: upload.mime,
        bytes: upload.bytes + upload.thumbBytes,
        ...meta(input, 'PHOTO'),
        createdAt: now,
      },
    });
    // Both photos are there: the pair enters « I vostri ricordi ».
    if (partner) await tx.memory.update({ where: { id: partner.id }, data: { inAlbum: true } });
    await enqueuePush(tx, {
      userId: ctx.partnerId,
      kind: partner ? 'photo_saved' : 'partner_photo',
      dedupeKey: `photo:${coupleId}:${today}:${ctx.partnerId}`,
      nome: me?.firstName ?? null,
      scheduledAt: now,
    });
    return created;
  });
  if (row === 'exists') throw new MediaError('DAILY_EXISTS');
  const memory = row ?? (await prisma.memory.findFirst({ where: { id: upload.id, coupleId } }));
  if (!memory) throw new MediaError('UPLOAD_NOT_FOUND');
  return toDTO(needStorage(), memory, viewer(ctx), MEDIA_LIMITS.readTtlSeconds);
}

// ── Lecture ────────────────────────────────────────────────────────────────

/** Who looks: `mine` and the time of day depend on them. */
export interface Viewer {
  userId: string;
  timezone: string;
}

function viewer(ctx: CoupleContext): Viewer {
  return { userId: ctx.userId, timezone: ctx.couple.timezone };
}

export async function toDTO(
  st: MediaStorage,
  m: Memory,
  v: Viewer,
  ttl: number,
): Promise<MemoryDTO> {
  const [url, thumbUrl] = await io(() =>
    Promise.all([st.presignGet(m.mediaKey, ttl), st.presignGet(m.thumbKey, ttl)]),
  );
  return {
    id: m.id,
    kind: m.kind,
    day: m.day,
    daily: m.dailyDay !== null,
    title: m.title,
    place: m.place,
    caption: m.caption,
    projectId: m.projectId,
    mine: m.authorId === v.userId,
    time: localTime(m.createdAt, v.timezone),
    createdAt: m.createdAt.toISOString(),
    media: {
      kind: m.kind,
      mime: m.mime,
      url,
      thumbUrl,
      width: m.width,
      height: m.height,
      durationMs: m.durationMs,
    },
  };
}

const ORDER = [
  { day: 'desc' },
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.MemoryOrderByWithRelationInput[];

/** Opaque page cursor: the last entry's (day, createdAt, id). */
function encodeCursor(m: Pick<Memory, 'day' | 'createdAt' | 'id'>): string {
  return Buffer.from(`${m.day}|${m.createdAt.toISOString()}|${m.id}`).toString('base64url');
}

function decodeCursor(c: string): { day: string; createdAt: Date; id: string } {
  const [day, at, id] = Buffer.from(c, 'base64url').toString('utf8').split('|');
  const createdAt = new Date(at ?? '');
  if (!day || !isCalendarDate(day) || Number.isNaN(createdAt.getTime()) || !id || id.length > 64)
    throw new MediaError('INVALID_INPUT');
  return { day, createdAt, id };
}

function olderThan(c: { day: string; createdAt: Date; id: string }): Prisma.MemoryWhereInput {
  return {
    OR: [
      { day: { lt: c.day } },
      { day: c.day, createdAt: { lt: c.createdAt } },
      { day: c.day, createdAt: c.createdAt, id: { lt: c.id } },
    ],
  };
}

/** Album entries: memories, and each photo pair of the day as one entry. */
async function albumPage(
  st: MediaStorage,
  ctx: CoupleContext,
  cursor: string | null,
  limit: number,
  projectId: string | null,
): Promise<{ items: AlbumEntryDTO[]; nextCursor: string | null }> {
  const coupleId = ctx.couple.id;
  const rows = await prisma.memory.findMany({
    where: {
      coupleId,
      inAlbum: true,
      ...(projectId ? { projectId } : {}),
      ...(cursor ? olderThan(decodeCursor(cursor)) : {}),
    },
    orderBy: ORDER,
    take: limit + 1,
  });
  const page = rows.slice(0, limit);
  const pairDays = page.filter((m) => m.dailyDay).map((m) => m.dailyDay!);
  const others = pairDays.length
    ? await prisma.memory.findMany({
        where: { coupleId, dailyDay: { in: pairDays }, inAlbum: false },
      })
    : [];
  const ttl = MEDIA_LIMITS.readTtlSeconds;
  const items = await Promise.all(
    page.map(async (m): Promise<AlbumEntryDTO> => {
      if (!m.dailyDay) return { type: 'memory', memory: await toDTO(st, m, viewer(ctx), ttl) };
      const pair = [m, ...others.filter((o) => o.dailyDay === m.dailyDay)];
      return {
        type: 'daily',
        day: m.dailyDay,
        photos: await Promise.all(pair.map((p) => toDTO(st, p, viewer(ctx), ttl))),
      };
    }),
  );
  const last = page[page.length - 1];
  return { items, nextCursor: rows.length > limit && last ? encodeCursor(last) : null };
}

/** The 3 latest memories linked to each project of the couple. */
async function projectPhotos(
  st: MediaStorage,
  coupleId: string,
): Promise<Record<string, ProjectPhotosDTO>> {
  const counts = await prisma.memory.groupBy({
    by: ['projectId'],
    where: { coupleId, projectId: { not: null } },
    _count: { _all: true },
  });
  const out: Record<string, ProjectPhotosDTO> = {};
  await Promise.all(
    counts.map(async (c) => {
      if (!c.projectId) return;
      const latest = await prisma.memory.findMany({
        where: { coupleId, projectId: c.projectId },
        orderBy: ORDER,
        take: 3,
      });
      out[c.projectId] = {
        count: c._count._all,
        photos: await Promise.all(
          latest.map(async (m) => ({
            id: m.id,
            title: m.title,
            kind: m.kind,
            thumbUrl: await io(() => st.presignGet(m.thumbKey, MEDIA_LIMITS.readTtlSeconds)),
          })),
        ),
      };
    }),
  );
  return out;
}

/**
 * Noi and the album: today's photos of the day, a page of memories (newest
 * first) and, on the first page, the photos of each project. With
 * `projectId`: that project's memories alone (no photo of the day there).
 */
export async function listMemories(
  userId: string,
  opts: {
    cursor?: string | null | undefined;
    limit?: number | undefined;
    projectId?: string | null | undefined;
  } = {},
  now = new Date(),
): Promise<MemoriesDTO> {
  const ctx = await loadCoupleContext(userId);
  const today = coupleDay(now, ctx.couple.timezone);
  const st = storage();
  if (!st)
    return {
      enabled: false,
      today,
      daily: { mine: null, partner: null },
      items: [],
      nextCursor: null,
      projects: {},
    };
  const limit = Math.min(Math.max(opts.limit ?? MEDIA_LIMITS.pageSize, 1), 60);
  const cursor = opts.cursor ?? null;
  const projectId = opts.projectId ?? null;
  const first = !cursor && !projectId;
  const dailyRows = first
    ? await prisma.memory.findMany({ where: { coupleId: ctx.couple.id, dailyDay: today } })
    : [];
  const ttl = MEDIA_LIMITS.readTtlSeconds;
  const pick = async (authorId: string) => {
    const m = dailyRows.find((r) => r.authorId === authorId);
    return m ? toDTO(st, m, viewer(ctx), ttl) : null;
  };
  const [mine, partner, page, projects] = await Promise.all([
    pick(userId),
    pick(ctx.partnerId),
    albumPage(st, ctx, cursor, limit, projectId),
    first ? projectPhotos(st, ctx.couple.id) : Promise.resolve({}),
  ]);
  return { enabled: true, today, daily: { mine, partner }, ...page, projects };
}

/** A memory the caller may see: any album entry, half of a pair, or today's photo. */
async function visible(ctx: CoupleContext, id: string, today: string): Promise<Memory> {
  const m = await prisma.memory.findFirst({ where: { id, coupleId: ctx.couple.id } });
  if (!m) throw new MediaError('NOT_FOUND');
  if (m.inAlbum || m.dailyDay === today) return m;
  if (m.dailyDay) {
    const pair = await prisma.memory.count({
      where: { coupleId: ctx.couple.id, dailyDay: m.dailyDay },
    });
    if (pair === 2) return m;
  }
  throw new MediaError('NOT_FOUND');
}

export async function getMemory(
  userId: string,
  id: string,
  now = new Date(),
): Promise<MemoryDetailDTO> {
  const st = needStorage();
  const ctx = await loadCoupleContext(userId);
  const today = coupleDay(now, ctx.couple.timezone);
  const m = await visible(ctx, id, today);
  const ttl = MEDIA_LIMITS.readTtlSeconds;
  const others = m.dailyDay
    ? await prisma.memory.findMany({
        where: { coupleId: ctx.couple.id, dailyDay: m.dailyDay, id: { not: m.id } },
      })
    : [];
  return {
    memory: await toDTO(st, m, viewer(ctx), ttl),
    pair: await Promise.all(others.map((o) => toDTO(st, o, viewer(ctx), ttl))),
  };
}

export interface MemoryPatch {
  title?: string | undefined;
  place?: string | null | undefined;
  day?: string | undefined;
  projectId?: string | null | undefined;
}

/** The author edits title, place, date and project of an album memory. */
export async function updateMemory(
  userId: string,
  id: string,
  patch: MemoryPatch,
  now = new Date(),
): Promise<MemoryDTO> {
  const st = needStorage();
  const ctx = await loadCoupleContext(userId);
  const today = coupleDay(now, ctx.couple.timezone);
  const m = await prisma.memory.findFirst({
    where: { id, coupleId: ctx.couple.id, authorId: userId, dailyDay: null },
  });
  if (!m) throw new MediaError('NOT_FOUND');
  const data: Prisma.MemoryUncheckedUpdateInput = {};
  if (patch.title !== undefined) {
    const title = line(patch.title, MEDIA_LIMITS.title);
    if (!title) throw new MediaError('INVALID_INPUT');
    data.title = title;
  }
  if (patch.place !== undefined) data.place = line(patch.place, MEDIA_LIMITS.place);
  if (patch.day !== undefined) {
    checkDay(patch.day, today);
    data.day = patch.day;
  }
  if (patch.projectId !== undefined) {
    await checkProject(ctx.couple.id, patch.projectId);
    data.projectId = patch.projectId;
  }
  const updated = await prisma.memory.update({ where: { id: m.id }, data });
  return toDTO(st, updated, viewer(ctx), MEDIA_LIMITS.readTtlSeconds);
}

/**
 * The author deletes a memory or a photo of the day; its files follow through
 * the purge queue. Half of a pair gone: the other photo leaves the album.
 */
export async function deleteMemory(userId: string, id: string): Promise<void> {
  const ctx = await loadCoupleContext(userId);
  const coupleId = ctx.couple.id;
  await prisma.$transaction(async (tx) => {
    await lockCouple(tx, coupleId);
    const m = await tx.memory.findFirst({ where: { id, coupleId, authorId: userId } });
    if (!m) throw new MediaError('NOT_FOUND');
    await tx.memory.delete({ where: { id: m.id } });
    if (m.dailyDay)
      await tx.memory.updateMany({
        where: { coupleId, dailyDay: m.dailyDay },
        data: { inAlbum: false },
      });
    await enqueuePurge(tx, memoryPrefix(coupleId, m.id));
  });
}

// ── Ménage ─────────────────────────────────────────────────────────────────

/**
 * Uploads never confirmed (past the grace period): their files, if any
 * arrived, are queued for deletion. That includes the uploads of a space or
 * an account erased since (no cascade), with files that arrived after the
 * erasing. Used uploads are forgotten after a day (they only served the
 * hourly limit), and what was sent is deleted once more: a file sent again
 * through a link still valid after the first deletion never stays.
 */
export async function purgeExpiredUploads(now = new Date()): Promise<number> {
  const stale = await prisma.mediaUpload.findMany({
    where: {
      consumedAt: null,
      expiresAt: { lt: new Date(now.getTime() - CONFIRM_GRACE_MS - 60_000) },
    },
    take: 200,
  });
  for (const u of stale)
    await prisma.$transaction(async (tx) => {
      const r = await tx.mediaUpload.deleteMany({ where: { id: u.id, consumedAt: null } });
      if (r.count) await enqueuePurge(tx, uploadPrefix(u));
    });
  const used = await prisma.mediaUpload.findMany({
    where: { consumedAt: { lt: new Date(now.getTime() - 86_400_000) } },
    take: 500,
  });
  if (used.length)
    await prisma.$transaction(async (tx) => {
      await enqueuePurges(
        tx,
        used.map((u) => incomingPrefix(uploadPrefix(u))),
      );
      await tx.mediaUpload.deleteMany({ where: { id: { in: used.map((u) => u.id) } } });
    });
  return stale.length;
}

// ── Export ─────────────────────────────────────────────────────────────────

/**
 * What the export carries: every album memory (with both photos of a pair),
 * today's photos and the person's own photos of the day; links valid 7 days.
 */
export async function exportMemories(
  coupleId: string,
  userId: string,
  timezone: string,
  now = new Date(),
): Promise<MemoryDTO[]> {
  const st = storage();
  if (!st) return [];
  const today = coupleDay(now, timezone);
  const rows = await prisma.memory.findMany({ where: { coupleId }, orderBy: ORDER });
  const pairs = new Map<string, number>();
  for (const r of rows) if (r.dailyDay) pairs.set(r.dailyDay, (pairs.get(r.dailyDay) ?? 0) + 1);
  // What the app shows (album, today's photos), plus my own photos of the
  // day that never found their pair.
  const shown = rows.filter(
    (r) =>
      !r.dailyDay || r.dailyDay === today || r.authorId === userId || pairs.get(r.dailyDay) === 2,
  );
  return Promise.all(
    shown.map((m) => toDTO(st, m, { userId, timezone }, MEDIA_LIMITS.exportTtlSeconds)),
  );
}
