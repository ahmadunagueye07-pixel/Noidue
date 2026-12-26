// La fenêtre d'avis du téléphone (voir review.ts pour le quand).
import * as StoreReview from 'expo-store-review';
import { prefs } from './storage';
import { REVIEW_ASKED } from './review';

/** Opens the official window at most once per install; silent when it cannot. */
export async function askReview(): Promise<void> {
  try {
    if (await prefs.get<boolean>(REVIEW_ASKED, false)) return;
    if (!(await StoreReview.isAvailableAsync())) return;
    // Written first: a crash or a second screen must not ask again.
    await prefs.set(REVIEW_ASKED, true);
    await StoreReview.requestReview();
  } catch {
    // An opinion is never worth an error on screen.
  }
}
