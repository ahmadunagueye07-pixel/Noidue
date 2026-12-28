// Demande d'avis : la fenêtre officielle du téléphone, une seule fois par
// installation, dans un moment heureux (les deux réponses viennent de s'ouvrir
// et la flamme tient depuis une semaine). Jamais de question avant : les
// stores interdisent de trier les avis.

export const REVIEW_AFTER_DAYS = 7;
/** Time to read the two answers before the window opens. */
export const REVIEW_DELAY_MS = 2500;
export const REVIEW_ASKED = 'reviewAsked';

export function shouldAskReview(s: {
  revealed: boolean;
  flameDays: number;
  asked: boolean;
}): boolean {
  return s.revealed && !s.asked && s.flameDays >= REVIEW_AFTER_DAYS;
}
