// Les fichiers que les souvenirs laissent sur le téléphone : copies du
// sélecteur, photos réencodées, vignettes, téléchargements pour partager, et
// le cache d'images. Tous vivent dans le cache privé de l'app ; aucun fichier
// de la personne (sa galerie) n'est jamais écrit ni effacé.
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { Platform } from 'react-native';
import { SHARE_PREFIX, shareExpired } from './media-rules';

export const isWeb = Platform.OS === 'web';
/** Folder of our own video copies and of the downloads made to share a memory. */
const OWN_DIR = 'noidue-media';
/** Where the picker, the image re-encoder and the thumbnails write. */
const LIB_DIRS = ['ImagePicker', 'ImageManipulator', 'VideoThumbnails', OWN_DIR];
const MEDIA_FILE = /\.(jpe?g|png|heic|heif|gif|webp|mp4|mov|m4v|3gp)$/i;

/** `file:///private/var/…/x%20y.jpg` → `/var/…/x y.jpg`, to compare two places. */
function pathOf(uri: string): string {
  let path = uri.replace(/^file:\/\//, '');
  try {
    path = decodeURI(path);
  } catch {
    // Keep it as written.
  }
  return path.replace(/^\/private\//, '/');
}

/** A file in this app's private cache (never one of the person's own files). */
export function inCache(uri: string): boolean {
  if (isWeb) return false;
  const cache = pathOf(Paths.cache.uri);
  return pathOf(uri).startsWith(cache.endsWith('/') ? cache : `${cache}/`);
}

export function sizeOf(uri: string): number {
  return new File(uri).size;
}

export function randomName(ext: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${rand}.${ext}`;
}

export function shareName(ext: string): string {
  return `${SHARE_PREFIX}${randomName(ext)}`;
}

/**
 * Deletes the copies made to share a memory, once the app that received
 * them has had time to read them. Runs before each new share and at launch.
 */
export function sweepSharedCopies(now: number = Date.now()): void {
  if (isWeb) return;
  try {
    const dir = new Directory(Paths.cache, OWN_DIR);
    if (!dir.exists) return;
    for (const entry of dir.list())
      if (
        entry instanceof File &&
        entry.name.startsWith(SHARE_PREFIX) &&
        shareExpired(entry.name, now)
      )
        entry.delete();
  } catch {
    // Nothing to clean.
  }
}

export function ownDir(): Directory {
  const dir = new Directory(Paths.cache, OWN_DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Deletes our own temporary files (never a file outside the app's cache). */
export function discardFiles(uris: string[]): void {
  if (isWeb) return;
  for (const uri of uris) {
    if (!inCache(uri)) continue;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // Already gone: nothing to do.
    }
  }
}

/**
 * At sign-out: the photos kept by the image cache and every temporary file
 * (picker copies, re-encoded photos, thumbnails, shared downloads).
 */
export async function clearMediaCache(): Promise<void> {
  if (isWeb) return;
  await Image.clearDiskCache().catch(() => false);
  await Image.clearMemoryCache().catch(() => false);
  for (const name of LIB_DIRS) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch {
      // Already gone.
    }
  }
  // The iPhone picker may write at the root of the cache.
  try {
    for (const entry of Paths.cache.list())
      if (entry instanceof File && MEDIA_FILE.test(entry.name)) entry.delete();
  } catch {
    // Nothing to clean.
  }
}
