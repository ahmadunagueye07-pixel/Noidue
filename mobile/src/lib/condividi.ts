// Une image dessinée par le serveur : gardée le temps de la voir et de la
// partager. Sur le téléphone, une copie dans le cache privé de l'app, effacée
// comme celles des souvenirs ; dans l'aperçu web, un simple téléchargement.
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ApiError } from '../api/client';
import { discardFiles, isWeb, ownDir, shareName, sweepSharedCopies } from './media-files';

/** Hands a file to the browser, which saves it under this name. */
export function saveInBrowser(url: string, name: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
}

/** Where the app can show the image, and another app read it. */
export async function keepImage(png: ArrayBuffer): Promise<string> {
  if (isWeb) return URL.createObjectURL(new Blob([png], { type: 'image/png' }));
  sweepSharedCopies();
  let uri: string | undefined;
  try {
    const file = new File(ownDir(), shareName('png'));
    uri = file.uri;
    await file.write(png);
    return uri;
  } catch {
    if (uri) discardFiles([uri]);
    throw new ApiError('SHARE_FAILED', 0);
  }
}

/** Opens the phone's own sheet: save, print, send. */
export async function shareImage(uri: string, title: string): Promise<void> {
  if (isWeb) return saveInBrowser(uri, `${title}.png`);
  try {
    await Sharing.shareAsync(uri, {
      mimeType: 'image/png',
      UTI: 'public.png',
      dialogTitle: title,
    });
  } catch {
    throw new ApiError('SHARE_FAILED', 0);
  }
}
