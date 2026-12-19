// Ce que le téléphone garde pour un compte (file hors ligne, brouillons,
// réglages). Rien de tout cela ne doit passer d'un compte à un autre.
import type { OfflineQueue } from '../offline/queue';

export interface AccountPrefs {
  remove(key: string): Promise<void>;
  removePrefix(prefix: string): Promise<void>;
}

/** Efface tout ce que le téléphone garde pour le compte précédent. */
export async function wipeAccountData(
  prefs: AccountPrefs,
  queue: Pick<OfflineQueue, 'clear'>,
): Promise<void> {
  await queue.clear();
  await prefs.removePrefix('draft:');
  await prefs.removePrefix('queued:');
  await prefs.remove('lostAnswer');
  await prefs.remove('me');
  await prefs.remove('onboardingDone');
  await prefs.remove('lockEnabled');
  await prefs.remove('partnerName');
  // Les dates du cycle ne quittent jamais le téléphone — ni ne passent à un autre compte.
  await prefs.remove('cycle');
}

/**
 * Après une session expirée, la même personne qui se reconnecte retrouve ses
 * réponses en attente ; une autre personne ne doit jamais les recevoir.
 */
export function accountChanged(previousId: string | null | undefined, nextId: string): boolean {
  return !!previousId && previousId !== nextId;
}
