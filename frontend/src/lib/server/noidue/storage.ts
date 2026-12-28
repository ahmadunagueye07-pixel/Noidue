// Stockage des souvenirs : Neon Object Storage (compatible S3), un dossier
// privé par branche Neon. Le serveur signe, vérifie et efface ; les fichiers
// passent directement entre l'app et le stockage (limite de 4,5 Mo des
// fonctions Vercel). Sans NOIDUE_STORAGE_*, storage() vaut null et les routes
// des médias répondent 503 STORAGE_NOT_CONFIGURED.
//
// Chaque envoi a son dossier : l'app dépose ses deux fichiers dans in/ (lien
// signé, réutilisable jusqu'à son expiration), puis le serveur les copie dans
// un sous-dossier à lui, vérifie cette copie et ne sert qu'elle. Un fichier
// renvoyé après la vérification n'atteint donc jamais personne.
import 'server-only';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface StoredObject {
  bytes: number;
  mime: string | null;
}

export interface MediaStorage {
  /** URL for one PUT of exactly `bytes` bytes of type `mime` (both signed). */
  presignPut(key: string, mime: string, bytes: number, ttlSeconds: number): Promise<string>;
  /** URL to read `key` for `ttlSeconds`. */
  presignGet(key: string, ttlSeconds: number): Promise<string>;
  /** Size and type, or null when the object does not exist. */
  head(key: string): Promise<StoredObject | null>;
  /** The first `n` bytes (fewer when the object is shorter). */
  firstBytes(key: string, n: number): Promise<Uint8Array>;
  /** Server-side copy, type kept; false when `from` does not exist. */
  copy(from: string, to: string): Promise<boolean>;
  /** Deleting a missing key is not an error. */
  deleteKey(key: string): Promise<void>;
  /** Up to `max` keys under `prefix`. */
  list(prefix: string, max: number): Promise<string[]>;
}

let override: MediaStorage | null | undefined;
let cached: MediaStorage | null | undefined;

/** Tests plug an in-memory storage here (`null`: storage not configured). */
export function setStorageForTests(s: MediaStorage | null | undefined): void {
  override = s;
}

export function storage(): MediaStorage | null {
  if (override !== undefined) return override;
  if (cached !== undefined) return cached;
  const endpoint = process.env.NOIDUE_STORAGE_ENDPOINT;
  const region = process.env.NOIDUE_STORAGE_REGION;
  const bucket = process.env.NOIDUE_STORAGE_BUCKET;
  const accessKeyId = process.env.NOIDUE_STORAGE_ACCESS_KEY_ID;
  const secretAccessKey = process.env.NOIDUE_STORAGE_SECRET_ACCESS_KEY;
  cached =
    endpoint && region && bucket && accessKeyId && secretAccessKey
      ? s3Storage(
          new S3Client({
            endpoint,
            region,
            // Neon: path-style addressing and SigV4 only.
            forcePathStyle: true,
            credentials: { accessKeyId, secretAccessKey },
            // No CRC32 headers on PUT URLs signed for the app.
            requestChecksumCalculation: 'WHEN_REQUIRED',
            responseChecksumValidation: 'WHEN_REQUIRED',
            maxAttempts: 3,
            requestHandler: { connectionTimeout: 5_000, requestTimeout: 15_000 },
          }),
          bucket,
        )
      : null;
  return cached;
}

/** Root of every key: `NOIDUE_STORAGE_PREFIX` keeps local tests apart. */
function root(): string {
  return process.env.NOIDUE_STORAGE_PREFIX ?? '';
}

/** Everything a couple space owns in storage. */
export function couplePrefix(coupleId: string): string {
  return `${root()}couples/${coupleId}/`;
}

/** One memory's folder (named after its upload): what was sent, and the copy shown. */
export function memoryPrefix(coupleId: string, memoryId: string): string {
  return `${couplePrefix(coupleId)}m/${memoryId}/`;
}

export type MediaExt = 'jpg' | 'mp4' | 'mov';

export interface MediaKeys {
  mediaKey: string;
  thumbKey: string;
}

/** Where the phone puts an upload's two files, in the upload's folder. Never shown as they are. */
export function incomingKeys(folder: string, ext: MediaExt): MediaKeys {
  return { mediaKey: `${folder}in/full.${ext}`, thumbKey: `${folder}in/thumb.jpg` };
}

export function incomingPrefix(folder: string): string {
  return `${folder}in/`;
}

/** The server's own copy of an upload, the one checked and shown: no upload link reaches it. */
export function checkedKeys(folder: string, copyId: string, ext: MediaExt): MediaKeys {
  return { mediaKey: `${folder}${copyId}/full.${ext}`, thumbKey: `${folder}${copyId}/thumb.jpg` };
}

export function checkedPrefix(folder: string, copyId: string): string {
  return `${folder}${copyId}/`;
}

/**
 * Everything a person put in storage for themselves (their profile photo):
 * it follows them from one space to the next, and goes with their account.
 */
export function userPrefix(userId: string): string {
  return `${root()}users/${userId}/`;
}

/** The folder of one profile photo upload: what was sent, and the copies made of it. */
export function profilePhotoPrefix(userId: string, uploadId: string): string {
  return `${userPrefix(userId)}photo/${uploadId}/`;
}

/** A profile photo's id: the upload it came from, then the checked copy shown. */
export function profilePhotoId(uploadId: string, copyId: string): string {
  return `${uploadId}.${copyId}`;
}

/** The upload a profile photo came from (its folder goes with the photo). */
export function profilePhotoUpload(photoId: string): string {
  return photoId.split('.')[0] ?? photoId;
}

export function profilePhotoKeys(userId: string, photoId: string): MediaKeys {
  const [uploadId = '', copyId = ''] = photoId.split('.');
  return checkedKeys(profilePhotoPrefix(userId, uploadId), copyId, 'jpg');
}

function statusOf(err: unknown): number | undefined {
  return (err as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata?.httpStatusCode;
}

function s3Storage(client: S3Client, bucket: string): MediaStorage {
  return {
    presignPut(key, mime, bytes, ttlSeconds) {
      return getSignedUrl(
        client,
        new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: mime, ContentLength: bytes }),
        // Signed headers: the upload must carry exactly this type and size.
        { expiresIn: ttlSeconds, signableHeaders: new Set(['content-type', 'content-length']) },
      );
    },
    presignGet(key, ttlSeconds) {
      return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
        expiresIn: ttlSeconds,
      });
    },
    async head(key) {
      try {
        const r = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return { bytes: r.ContentLength ?? 0, mime: r.ContentType ?? null };
      } catch (err) {
        if (statusOf(err) === 404) return null;
        throw err;
      }
    },
    async firstBytes(key, n) {
      const r = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key, Range: `bytes=0-${n - 1}` }),
      );
      const all = (await r.Body?.transformToByteArray()) ?? new Uint8Array();
      return all.subarray(0, n);
    },
    async copy(from, to) {
      try {
        await client.send(
          new CopyObjectCommand({
            Bucket: bucket,
            Key: to,
            CopySource: encodeURI(`${bucket}/${from}`),
            MetadataDirective: 'COPY',
          }),
        );
        return true;
      } catch (err) {
        if (statusOf(err) === 404) return false;
        throw err;
      }
    },
    async deleteKey(key) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      } catch (err) {
        if (statusOf(err) !== 404) throw err;
      }
    },
    async list(prefix, max) {
      const r = await client.send(
        new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, MaxKeys: max }),
      );
      return (r.Contents ?? []).flatMap((o) => (o.Key ? [o.Key] : []));
    },
  };
}
