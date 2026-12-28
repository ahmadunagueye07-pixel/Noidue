// Ce que le téléphone garde pour un compte (file hors ligne, brouillons,
// réglages). Rien de tout cela ne doit passer d'un compte à un autre.
import type { OfflineQueue } from '../offline/queue';
import { SNAPSHOT_PREFIX } from './snapshot';

export interface AccountPrefs {
  remove(key: string): Promise<void>;
  removePrefix(prefix: string): Promise<void>;
}

/**
 * What was written for this space: it must never reach the next one, neither
 * the answers still waiting to leave nor the drafts nor the partner's name.
 */
export async function wipeSpaceData(
  prefs: AccountPrefs,
  queue: Pick<OfflineQueue, 'clear'>,
): Promise<void> {
  await queue.clear();
  await prefs.removePrefix('draft:');
  await prefs.removePrefix('queued:');
  // Games begun and not sealed yet (lib/partita.ts).
  await prefs.removePrefix('gioco:');
  // The last space and evening shown (state/snapshot.ts).
  await prefs.removePrefix(SNAPSHOT_PREFIX);
  // The last evening opened here (state/tonight.ts).
  await prefs.remove('letta');
  // The last « Ti penso » shown here (state/ti-penso.ts).
  await prefs.remove('cuore');
  // The threads of the week's heart shown here (state/fili.ts).
  await prefs.remove('fili');
  // The last finished heart opened here (state/fili.ts).
  await prefs.remove('cuoreVisto');
  // The last whole sentence discovered here (state/fili.ts).
  await prefs.remove('fraseLetta');
  await prefs.remove('lostAnswer');
  await prefs.remove('partnerName');
  await prefs.remove('inviteSent');
}

/** Efface tout ce que le téléphone garde pour le compte précédent. */
export async function wipeAccountData(
  prefs: AccountPrefs,
  queue: Pick<OfflineQueue, 'clear'>,
): Promise<void> {
  await wipeSpaceData(prefs, queue);
  await prefs.remove('me');
  await prefs.remove('onboardingDone');
  await prefs.remove('lockEnabled');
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
