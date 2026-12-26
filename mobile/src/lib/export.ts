// « Scarica i vostri ricordi » : le fichier JSON du serveur, partagé depuis le
// téléphone (Fichiers, AirDrop, e-mail…) ou téléchargé dans l'aperçu web.
// Le fichier contient des réponses privées : il vit dans le cache privé de
// l'app, et l'export précédent est effacé avant d'écrire le suivant.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

const isExport = (name: string) => /^noidue-.*\.json$/.test(name);

/** Removes the files earlier exports left in the cache (also at sign-out). */
export function clearExports(): void {
  if (Platform.OS === 'web') return;
  try {
    for (const entry of Paths.cache.list())
      if (entry instanceof File && isExport(entry.name)) entry.delete();
  } catch {
    // Nothing to clean, or the cache is gone: never blocks the caller.
  }
}

export async function saveAndShare(json: string, name: string): Promise<'shared' | 'downloaded'> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return 'downloaded';
  }
  clearExports();
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(json);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'I vostri ricordi',
  });
  return 'shared';
}
