// Photos et vidéos des souvenirs : choisir, préparer, envoyer, effacer.
// - Une photo est redessinée en JPEG (2048 px au plus) : la position GPS et
//   les autres métadonnées ne quittent jamais le téléphone.
// - Une vidéo part telle quelle (une minute, 100 Mo au plus), sur une copie
//   privée dont la position a été effacée ; sa vignette est une image à 0,5 s.
// - Le fichier va directement au stockage privé par un lien signé (15 min) ;
//   le serveur le vérifie ensuite avant de le garder.
// - La photo de profil : un carré pris au milieu (recadré par la personne dans
//   le sélecteur), redessiné en JPEG de 1024 px, et sa vignette de 256 px.
// Tout ce qui est écrit ici vit dans le cache de l'app, effacé après l'envoi
// et à la déconnexion (clearMediaCache). L'aperçu web montre les souvenirs
// mais n'en ajoute pas (APP_ONLY) : l'envoi passe par le téléphone.
import { File, FileMode, UploadType } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { ApiError, type Api } from '../api/client';
import type { MediaKind, UploadTicket } from '../api/types';
import {
  MEDIA,
  PROFILE,
  fitWithin,
  sentPercent,
  squareCut,
  videoMimeFromHeader,
  videoProblem,
  type VideoMime,
} from './media-rules';
import {
  discardFiles,
  inCache,
  isWeb,
  ownDir,
  randomName,
  shareName,
  sizeOf,
  sweepSharedCopies,
} from './media-files';
import { metadataRegions, scrubLocations } from './mp4-location';

export type MediaSource = 'camera' | 'library';

export interface Prepared {
  kind: MediaKind;
  mime: 'image/jpeg' | VideoMime;
  file: { uri: string; bytes: number };
  thumb: { uri: string; bytes: number };
  width: number | null;
  height: number | null;
  durationMs: number | null;
  /** Our own temporary files, deleted once sent or abandoned. */
  temp: string[];
}

/**
 * Opens the photo library or the camera (photo only). Null when the person
 * changes their mind. The camera asks for its permission first.
 */
export async function pickMedia(
  source: MediaSource,
  allowVideo: boolean,
): Promise<ImagePicker.ImagePickerAsset | null> {
  return pick(source, allowVideo, false);
}

/**
 * The same, for the profile photo: a photo only, which the person frames as
 * a square in the picker before it comes back.
 */
export async function pickProfilePhoto(
  source: MediaSource,
): Promise<ImagePicker.ImagePickerAsset | null> {
  return pick(source, false, true);
}

async function pick(
  source: MediaSource,
  allowVideo: boolean,
  square: boolean,
): Promise<ImagePicker.ImagePickerAsset | null> {
  if (isWeb) throw new ApiError('APP_ONLY', 0);
  const common: ImagePicker.ImagePickerOptions = {
    quality: 1,
    exif: false,
    allowsEditing: square,
    ...(square ? { aspect: [1, 1] as [number, number] } : {}),
    // iPhone: HEIC photos and HEVC videos come as JPEG / H.264, readable by every phone.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new ApiError('CAMERA_PERMISSION', 0);
    result = await ImagePicker.launchCameraAsync({ ...common, mediaTypes: 'images' });
  } else {
    result = await ImagePicker.launchImageLibraryAsync({
      ...common,
      mediaTypes: allowVideo ? ['images', 'videos'] : 'images',
    });
  }
  if (result.canceled) return null;
  return result.assets[0] ?? null;
}

interface Jpeg {
  uri: string;
  width: number;
  height: number;
}

/** Re-encodes an image as JPEG, its longest side at most `max` (drops all metadata). */
async function renderJpeg(
  uri: string,
  width: number,
  height: number,
  max: number,
  quality: number,
): Promise<Jpeg> {
  const context = ImageManipulator.manipulate(uri);
  try {
    const fit = fitWithin(width, height, max);
    if (fit) context.resize(fit);
    const image = await context.renderAsync();
    try {
      return await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** Same, checked: the picker may report the size before rotation. */
async function jpegWithin(
  uri: string,
  width: number,
  height: number,
  max: number,
  quality: number,
  temp: string[],
): Promise<Jpeg> {
  let out = await renderJpeg(uri, width, height, max, quality);
  temp.push(out.uri);
  if (Math.max(out.width, out.height) > max) {
    out = await renderJpeg(out.uri, out.width, out.height, max, quality);
    temp.push(out.uri);
  }
  return out;
}

/**
 * A square cut from the middle of the image, at most `max` px a side, as a
 * JPEG without metadata. The size is read from the image itself, once
 * rotated: the picker may report it before rotation.
 */
async function squareJpeg(
  uri: string,
  max: number,
  quality: number,
  temp: string[],
): Promise<Jpeg> {
  const load = ImageManipulator.manipulate(uri);
  try {
    const original = await load.renderAsync();
    try {
      const cut = squareCut(original.width, original.height, max);
      if (!cut) throw new ApiError('MEDIA_UNREADABLE', 0);
      const context = ImageManipulator.manipulate(original);
      try {
        context.crop(cut.crop);
        if (cut.size) context.resize({ width: cut.size, height: cut.size });
        const image = await context.renderAsync();
        try {
          const out = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
          temp.push(out.uri);
          return out;
        } finally {
          image.release();
        }
      } finally {
        context.release();
      }
    } finally {
      original.release();
    }
  } finally {
    load.release();
  }
}

/**
 * The profile photo to send: the square (1024 px) and its thumbnail
 * (256 px). Fails with MEDIA_UNREADABLE, leaving nothing behind.
 */
export async function prepareProfilePhoto(asset: ImagePicker.ImagePickerAsset): Promise<Prepared> {
  if (isWeb) throw new ApiError('APP_ONLY', 0);
  const temp = inCache(asset.uri) ? [asset.uri] : [];
  try {
    if (asset.type === 'video') throw new ApiError('MEDIA_INVALID', 0);
    const full = await squareJpeg(asset.uri, PROFILE.photoMax, PROFILE.photoQuality, temp);
    const thumb = await squareJpeg(full.uri, PROFILE.thumbMax, PROFILE.thumbQuality, temp);
    const p: Prepared = {
      kind: 'PHOTO',
      mime: 'image/jpeg',
      file: { uri: full.uri, bytes: sizeOf(full.uri) },
      thumb: { uri: thumb.uri, bytes: sizeOf(thumb.uri) },
      width: full.width,
      height: full.height,
      durationMs: null,
      temp,
    };
    if (
      !(p.file.bytes > 0 && p.file.bytes <= PROFILE.photoBytes) ||
      !(p.thumb.bytes > 0 && p.thumb.bytes <= MEDIA.thumbBytes)
    )
      throw new ApiError('MEDIA_UNREADABLE', 0);
    return p;
  } catch (e) {
    discardFiles(temp);
    if (e instanceof ApiError) throw e;
    throw new ApiError('MEDIA_UNREADABLE', 0);
  }
}

async function preparePhoto(
  asset: ImagePicker.ImagePickerAsset,
  temp: string[],
): Promise<Prepared> {
  const full = await jpegWithin(
    asset.uri,
    asset.width,
    asset.height,
    MEDIA.photoMax,
    MEDIA.photoQuality,
    temp,
  );
  const thumb = await jpegWithin(
    full.uri,
    full.width,
    full.height,
    MEDIA.thumbMax,
    MEDIA.thumbQuality,
    temp,
  );
  return {
    kind: 'PHOTO',
    mime: 'image/jpeg',
    file: { uri: full.uri, bytes: sizeOf(full.uri) },
    thumb: { uri: thumb.uri, bytes: sizeOf(thumb.uri) },
    width: full.width,
    height: full.height,
    durationMs: null,
    temp,
  };
}

/** A copy of the video in our cache: the person's own file is never written to. */
function privateCopy(uri: string, temp: string[]): File {
  if (inCache(uri)) return new File(uri);
  // The extension tells the iPhone's video reader what the container is.
  const ext = /\.(mp4|mov|m4v|3gp)$/i.exec(uri)?.[1]?.toLowerCase() ?? 'mp4';
  const copy = new File(ownDir(), randomName(ext));
  new File(uri).copy(copy);
  temp.push(copy.uri);
  return copy;
}

/** Blanks the GPS position kept in the video's metadata (same size, same place). */
async function scrubVideoLocation(file: File): Promise<void> {
  const handle = file.open(FileMode.ReadWrite);
  try {
    const size = handle.size ?? 0;
    const regions = metadataRegions(size, (offset) => {
      handle.offset = offset;
      return handle.readBytesSync(16);
    });
    for (const region of regions) {
      handle.offset = region.offset;
      const bytes = await handle.readBytes(region.size);
      if (scrubLocations(bytes) === 0) continue;
      handle.offset = region.offset;
      await handle.writeBytes(bytes);
    }
  } finally {
    handle.close();
  }
}

function readHead(file: File): Uint8Array {
  const handle = file.open(FileMode.ReadOnly);
  try {
    return handle.readBytesSync(12);
  } finally {
    handle.close();
  }
}

async function prepareVideo(
  asset: ImagePicker.ImagePickerAsset,
  temp: string[],
): Promise<Prepared> {
  const durationMs =
    asset.duration != null && asset.duration > 0 ? Math.round(asset.duration) : null;
  const pickedBytes = asset.fileSize ?? sizeOf(asset.uri);
  const early = videoProblem(durationMs, pickedBytes);
  if (early) throw new ApiError(early, 0);

  const file = privateCopy(asset.uri, temp);
  const mime = videoMimeFromHeader(readHead(file));
  if (!mime) throw new ApiError('VIDEO_FORMAT', 0);
  const bytes = file.size;
  const late = videoProblem(durationMs, bytes);
  if (late) throw new ApiError(late, 0);
  await scrubVideoLocation(file);

  const frame = await VideoThumbnails.getThumbnailAsync(file.uri, {
    time: durationMs != null ? Math.min(500, Math.floor(durationMs / 2)) : 500,
    quality: 0.9,
  });
  temp.push(frame.uri);
  const thumb = await jpegWithin(
    frame.uri,
    frame.width,
    frame.height,
    MEDIA.thumbMax,
    MEDIA.thumbQuality,
    temp,
  );
  return {
    kind: 'VIDEO',
    mime,
    file: { uri: file.uri, bytes },
    thumb: { uri: thumb.uri, bytes: sizeOf(thumb.uri) },
    width: asset.width > 0 ? asset.width : null,
    height: asset.height > 0 ? asset.height : null,
    durationMs,
    temp,
  };
}

/**
 * Turns the chosen photo or video into the two files to send. The picker's
 * own copy is temporary too. Fails with a stable code (VIDEO_TOO_LONG,
 * VIDEO_TOO_BIG, VIDEO_FORMAT, MEDIA_UNREADABLE), leaving nothing behind.
 */
export async function prepareMedia(
  asset: ImagePicker.ImagePickerAsset,
  allowVideo: boolean,
): Promise<Prepared> {
  if (isWeb) throw new ApiError('APP_ONLY', 0);
  const temp = inCache(asset.uri) ? [asset.uri] : [];
  try {
    const video = asset.type === 'video';
    if (video && !allowVideo) throw new ApiError('MEDIA_INVALID', 0);
    const p = video ? await prepareVideo(asset, temp) : await preparePhoto(asset, temp);
    const fileOk = p.kind === 'VIDEO' || (p.file.bytes > 0 && p.file.bytes <= MEDIA.photoBytes);
    if (!fileOk || !(p.thumb.bytes > 0 && p.thumb.bytes <= MEDIA.thumbBytes))
      throw new ApiError('MEDIA_UNREADABLE', 0);
    return p;
  } catch (e) {
    discardFiles(temp);
    if (e instanceof ApiError) throw e;
    throw new ApiError('MEDIA_UNREADABLE', 0);
  }
}

/** Deletes the temporary files of a prepared photo or video (sent or not). */
export function discardMedia(prepared: Prepared | null | undefined): void {
  if (prepared) discardFiles(prepared.temp);
}

// ── Envoi ──────────────────────────────────────────────────────────────────

/** One photo or video on its way: keeps its link between two tries. */
export interface UploadJob {
  /** `profile`: my profile photo (PUT /api/me/photo confirms it). */
  purpose: 'memory' | 'daily' | 'profile';
  prepared: Prepared;
  ticket: UploadTicket | null;
  /** Both files are in the storage: only the confirmation is left. */
  sent: boolean;
}

export function newJob(purpose: UploadJob['purpose'], prepared: Prepared): UploadJob {
  return { purpose, prepared, ticket: null, sent: false };
}

/** After a refusal that makes the link useless, the next try starts from a new one. */
export function resetJob(job: UploadJob): void {
  job.ticket = null;
  job.sent = false;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function putOnce(
  url: string,
  uri: string,
  mime: string,
  onSent: (bytes: number) => void,
  signal: AbortSignal | undefined,
): Promise<number> {
  // The signed link covers Content-Type and the exact length: both must match.
  const res = await new File(uri).upload(url, {
    httpMethod: 'PUT',
    uploadType: UploadType.BINARY_CONTENT,
    headers: { 'Content-Type': mime },
    mimeType: mime,
    onProgress: ({ bytesSent }) => onSent(bytesSent),
    ...(signal ? { signal } : {}),
  });
  return res.status;
}

/** PUT to a signed link: three tries on a lost connection or a storage hiccup. */
async function put(
  url: string,
  uri: string,
  mime: string,
  onSent: (bytes: number) => void,
  signal: AbortSignal | undefined,
): Promise<void> {
  let status = 0;
  for (let attempt = 1; attempt <= 3; attempt++) {
    status = 0;
    try {
      status = await putOnce(url, uri, mime, onSent, signal);
    } catch {
      if (signal?.aborted) throw new ApiError('CANCELLED', 0);
    }
    if (status >= 200 && status < 300) return;
    // 403: the link expired or does not match the file; another 4xx never will.
    if (status >= 400 && status < 500) throw new ApiError('UPLOAD_FAILED', status);
    if (attempt === 3) break;
    await wait(1500 * attempt);
    if (signal?.aborted) throw new ApiError('CANCELLED', 0);
  }
  throw new ApiError(status >= 500 ? 'STORAGE_UNAVAILABLE' : 'OFFLINE', status);
}

/**
 * Sends both files of a job (asking for a link first when needed) and
 * returns the upload id to confirm. `onProgress` gets a whole percent.
 */
export async function sendJob(
  api: Api,
  job: UploadJob,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  const { prepared } = job;
  const expiresSoon = (t: UploadTicket) => Date.parse(t.expiresAt) - Date.now() < 60_000;
  if (!job.ticket || (!job.sent && expiresSoon(job.ticket))) {
    job.sent = false;
    job.ticket = await api.post<UploadTicket>('/api/couple/media/uploads', {
      purpose: job.purpose,
      kind: prepared.kind,
      mime: prepared.mime,
      bytes: prepared.file.bytes,
      thumbBytes: prepared.thumb.bytes,
    });
  }
  const ticket = job.ticket;
  if (!job.sent) {
    const total = prepared.file.bytes + prepared.thumb.bytes;
    try {
      await put(
        ticket.thumb.url,
        prepared.thumb.uri,
        ticket.thumb.mime,
        (n) => onProgress?.(sentPercent(n, total)),
        signal,
      );
      await put(
        ticket.file.url,
        prepared.file.uri,
        ticket.file.mime,
        (n) => onProgress?.(sentPercent(prepared.thumb.bytes + n, total)),
        signal,
      );
    } catch (e) {
      if (e instanceof ApiError && e.code === 'UPLOAD_FAILED') resetJob(job);
      throw e;
    }
    job.sent = true;
  }
  onProgress?.(100);
  return ticket.uploadId;
}

// ── Partage et nettoyage ───────────────────────────────────────────────────

/**
 * Downloads a memory to the private cache, to hand it to the share sheet.
 * The copy is swept 10 minutes later (next share or next launch), and at
 * sign-out with everything else.
 */
export async function downloadForShare(
  url: string,
  kind: MediaKind,
  mime: string,
): Promise<string> {
  if (isWeb) throw new ApiError('APP_ONLY', 0);
  sweepSharedCopies();
  const ext = kind === 'PHOTO' ? 'jpg' : mime === 'video/quicktime' ? 'mov' : 'mp4';
  const target = new File(ownDir(), shareName(ext));
  try {
    const file = await File.downloadFileAsync(url, target);
    return file.uri;
  } catch {
    discardFiles([target.uri]);
    throw new ApiError('SHARE_FAILED', 0);
  }
}
