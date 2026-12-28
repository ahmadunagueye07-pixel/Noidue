// La photo de profil de chacun, à la place de l'initiale. Chaque personne
// choisit, change ou retire la sienne, jamais celle de l'autre ; seuls les
// deux membres de l'espace la voient (jamais la page publique d'invitation).
//
// Elle passe par le même envoi que les souvenirs (createUpload, purpose
// « profile » : JPEG vérifié, liens signés) mais vit dans le dossier de la
// personne, users/<id>/photo/<envoi>/ : elle la suit d'un espace à l'autre et
// part avec son compte. Une nouvelle photo efface l'ancienne. Son id dit d'où
// elle vient : « <envoi>.<copie> », la copie vérifiée par le serveur.
import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/server/prisma';
import {
  checkUploadedFiles,
  consumeUpload,
  io,
  MEDIA_LIMITS,
  MediaError,
  needStorage,
} from './memories';
import {
  profilePhotoId,
  profilePhotoKeys,
  profilePhotoPrefix,
  profilePhotoUpload,
  storage,
  type MediaStorage,
} from './storage';
import { enqueuePurge } from './storage-purge';
import type { CouplePhotosDTO, ProfilePhotoDTO } from './types';

async function photoDTO(
  st: MediaStorage,
  userId: string,
  photoId: string,
  ttlSeconds: number,
): Promise<ProfilePhotoDTO> {
  const { mediaKey, thumbKey } = profilePhotoKeys(userId, photoId);
  const [url, thumbUrl] = await io(() =>
    Promise.all([st.presignGet(mediaKey, ttlSeconds), st.presignGet(thumbKey, ttlSeconds)]),
  );
  return { id: photoId, url, thumbUrl };
}

/** My photo and my partner's, links valid one hour; nobody else's. */
export async function getCouplePhotos(userId: string): Promise<CouplePhotosDTO> {
  const st = storage();
  if (!st) return { enabled: false, me: null, partner: null };
  const me = await prisma.user.findUnique({
    where: { id: userId },
    select: { photoId: true, coupleMember: { select: { coupleId: true } } },
  });
  // Whoever left a space is no longer a member: they see no one, no one sees them.
  const partner = me?.coupleMember
    ? await prisma.coupleMember.findFirst({
        where: { coupleId: me.coupleMember.coupleId, userId: { not: userId } },
        select: { userId: true, user: { select: { photoId: true } } },
      })
    : null;
  const ttl = MEDIA_LIMITS.readTtlSeconds;
  return {
    enabled: true,
    me: me?.photoId ? await photoDTO(st, userId, me.photoId, ttl) : null,
    partner: partner?.user.photoId
      ? await photoDTO(st, partner.userId, partner.user.photoId, ttl)
      : null,
  };
}

/** My row, locked: two photo changes at once never lose track of a file. */
async function lockedPhoto(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<{ photoId: string | null } | null> {
  const rows = await tx.$queryRaw<{ photoId: string | null }[]>`
    SELECT "photoId" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
  return rows[0] ?? null;
}

/**
 * « Cambia la foto »: once its files are checked, the upload becomes my
 * photo and the previous one's files go. A confirmation sent twice is
 * harmless; an upload refused, or replaced since, is not found.
 */
export async function setProfilePhoto(
  userId: string,
  uploadId: string,
  now = new Date(),
): Promise<CouplePhotosDTO> {
  needStorage();
  const upload = await prisma.mediaUpload.findFirst({
    where: { id: uploadId, userId, purpose: 'profile' },
  });
  if (!upload) throw new MediaError('UPLOAD_NOT_FOUND');
  let changed = false;
  if (!upload.consumedAt) {
    const files = await checkUploadedFiles(upload, now);
    changed = await prisma.$transaction(async (tx) => {
      const me = await lockedPhoto(tx, userId);
      if (!me || !(await consumeUpload(tx, upload.id, now))) {
        // Another confirmation got there first: this copy is not the one shown.
        await enqueuePurge(tx, files.copyPrefix);
        return false;
      }
      await tx.user.update({
        where: { id: userId },
        data: { photoId: profilePhotoId(upload.id, files.copyId) },
      });
      await enqueuePurge(tx, files.incomingPrefix);
      if (me.photoId && profilePhotoUpload(me.photoId) !== upload.id)
        await enqueuePurge(tx, profilePhotoPrefix(userId, profilePhotoUpload(me.photoId)));
      return true;
    });
  }
  if (!changed) {
    const me = await prisma.user.findUnique({ where: { id: userId }, select: { photoId: true } });
    if (!me?.photoId || profilePhotoUpload(me.photoId) !== upload.id)
      throw new MediaError('UPLOAD_NOT_FOUND');
  }
  return getCouplePhotos(userId);
}

/** « Rimuovi la foto »: the initial comes back, the files go. */
export async function removeProfilePhoto(userId: string): Promise<CouplePhotosDTO> {
  await prisma.$transaction(async (tx) => {
    const me = await lockedPhoto(tx, userId);
    if (!me?.photoId) return;
    await tx.user.update({ where: { id: userId }, data: { photoId: null } });
    await enqueuePurge(tx, profilePhotoPrefix(userId, profilePhotoUpload(me.photoId)));
  });
  return getCouplePhotos(userId);
}

/** My own photo in « Scarica i vostri ricordi »: a link valid 7 days. */
export async function exportProfilePhoto(
  userId: string,
  photoId: string | null,
): Promise<{ url: string } | null> {
  const st = storage();
  if (!st || !photoId) return null;
  const { url } = await photoDTO(st, userId, photoId, MEDIA_LIMITS.exportTtlSeconds);
  return { url };
}
