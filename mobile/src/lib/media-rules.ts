// Règles des photos et vidéos des souvenirs, sans module natif (testées à
// part). Les limites sont celles du serveur : MEDIA_LIMITS dans
// frontend/src/lib/server/noidue/memories.ts.
import { parseDateInput } from './dates';
import type { FormResult } from './noi-forms';

export const MEDIA = {
  /** Longest side of a photo once prepared on the phone (px). */
  photoMax: 2048,
  /** Longest side of a thumbnail (px). */
  thumbMax: 480,
  photoQuality: 0.85,
  thumbQuality: 0.7,
  photoBytes: 15 * 1024 * 1024,
  videoBytes: 100 * 1024 * 1024,
  thumbBytes: 1024 * 1024,
  videoMs: 60_000,
  title: 60,
  place: 60,
  caption: 140,
  firstDay: '1950-01-01',
} as const;

/**
 * The profile photo: a square cut from the middle, then a small one for the
 * rounds. The server's limit is MEDIA_LIMITS.profileBytes.
 */
export const PROFILE = {
  /** Side of the square once prepared on the phone (px). */
  photoMax: 1024,
  /** Side of its thumbnail, enough for a round of 80 pt (px). */
  thumbMax: 256,
  photoQuality: 0.85,
  thumbQuality: 0.8,
  photoBytes: 3 * 1024 * 1024,
} as const;

export interface SquareCut {
  crop: { originX: number; originY: number; width: number; height: number };
  /** The side to bring the square down to; null when it already fits. */
  size: number | null;
}

/** The middle square of an image, in whole pixels that never pass its edges. */
export function squareCut(width: number, height: number, max: number): SquareCut | null {
  const w = Math.floor(width);
  const h = Math.floor(height);
  if (!(Number.isFinite(w) && Number.isFinite(h) && w >= 1 && h >= 1)) return null;
  const side = Math.min(w, h);
  return {
    crop: {
      originX: Math.floor((w - side) / 2),
      originY: Math.floor((h - side) / 2),
      width: side,
      height: side,
    },
    size: side > max ? max : null,
  };
}

/** The resize that brings the longest side down to `max`; null when it already fits. */
export function fitWithin(
  width: number,
  height: number,
  max: number,
): { width: number } | { height: number } | null {
  if (!(width > 0 && height > 0)) return null;
  if (width <= max && height <= max) return null;
  return width >= height ? { width: max } : { height: max };
}

export type VideoMime = 'video/mp4' | 'video/quicktime';

/** Same brands as the server (media-sniff.ts): an `ftyp` box first, with a video brand. */
const VIDEO_BRANDS = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'M4VP',
  'qt  ',
  '3gp4',
  '3gp5',
  '3gp6',
  '3g2a',
  'mmp4',
  'MSNV',
]);

/**
 * What the first 12 bytes of a video really are: the phone's name or type is
 * not trusted, the server would refuse a file that does not match.
 */
export function videoMimeFromHeader(head: Uint8Array): VideoMime | null {
  if (head.length < 12) return null;
  const text = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  if (text(4, 8) !== 'ftyp') return null;
  const brand = text(8, 12);
  if (!VIDEO_BRANDS.has(brand)) return null;
  return brand === 'qt  ' ? 'video/quicktime' : 'video/mp4';
}

export type VideoProblem = 'VIDEO_TOO_LONG' | 'VIDEO_TOO_BIG';

/** A video longer than a minute or heavier than 100 MB is refused before sending. */
export function videoProblem(durationMs: number | null, bytes: number): VideoProblem | null {
  // Players round the duration: a 60.4 s clip is still « one minute ».
  if (durationMs != null && durationMs > MEDIA.videoMs + 500) return 'VIDEO_TOO_LONG';
  if (bytes > MEDIA.videoBytes) return 'VIDEO_TOO_BIG';
  return null;
}

/** Same cleaning as the server: spaces and line breaks become one space. */
export function cleanLine(v: string): string {
  return v.replace(/\s+/g, ' ').trim();
}

export interface MemoryForm {
  title: string;
  place: string | null;
  day: string;
}

const NO_TITLE = 'Dai un titolo a questo ricordo.';
const LONG_TITLE = `Il titolo può avere al massimo ${MEDIA.title} caratteri.`;
const LONG_PLACE = `Il luogo può avere al massimo ${MEDIA.place} caratteri.`;
const BAD_DAY = 'Scrivi una data passata, per esempio 14/02/2024.';

/** « Aggiungi un ricordo »: title, place and date as typed, or a gentle message. */
export function memoryForm(
  titleText: string,
  placeText: string,
  dayText: string,
  today: string,
): FormResult<MemoryForm> {
  const title = cleanLine(titleText);
  if (!title) return { ok: false, error: NO_TITLE };
  if (title.length > MEDIA.title) return { ok: false, error: LONG_TITLE };
  const place = cleanLine(placeText);
  if (place.length > MEDIA.place) return { ok: false, error: LONG_PLACE };
  const day = parseDateInput(dayText);
  if (!day || day < MEDIA.firstDay || day > today) return { ok: false, error: BAD_DAY };
  return { ok: true, value: { title, place: place || null, day } };
}

/** The caption of the photo of the day: optional, one line. */
export function captionForm(text: string): FormResult<string | null> {
  const caption = cleanLine(text);
  if (caption.length > MEDIA.caption)
    return { ok: false, error: `Al massimo ${MEDIA.caption} caratteri.` };
  return { ok: true, value: caption || null };
}

/** Whole percent sent, never above 100 (a progress event may overshoot). */
export function sentPercent(sent: number, total: number): number {
  if (!(total > 0) || !(sent > 0)) return 0;
  return Math.min(100, Math.floor((sent / total) * 100));
}

// ── Copies made to share ──────────────────────────────────────────────────

/** Copies made to share a memory start with this, to be found and swept. */
export const SHARE_PREFIX = 'share-';
/** The app that receives a shared copy may read it late (Android): kept 10 minutes. */
export const SHARE_KEEP_MS = 10 * 60_000;

/** When a copy made to share was written, read back from its name (NaN if unknown). */
export function sharedAt(name: string): number {
  if (!name.startsWith(SHARE_PREFIX)) return NaN;
  const stamp = name.slice(SHARE_PREFIX.length).split('-')[0] ?? '';
  return /^[0-9a-z]+$/.test(stamp) ? parseInt(stamp, 36) : NaN;
}

/** A shared copy to delete now: old enough, or with a name we cannot date. */
export function shareExpired(name: string, now: number): boolean {
  const at = sharedAt(name);
  return !Number.isFinite(at) || now - at > SHARE_KEEP_MS;
}
