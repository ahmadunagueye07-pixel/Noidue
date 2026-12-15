import type { CoupleState } from '../api/types';

export type EntryRoute = '/inizio/accedi' | '/inizio/collega' | '/inizio/progetti' | '/(tabs)/oggi';

/** Où ouvrir l'app selon la session, le couple et l'onboarding. */
export function nextRoute(state: {
  session: boolean;
  couple: CoupleState | null;
  onboardingDone: boolean;
}): EntryRoute {
  if (!state.session) return '/inizio/accedi';
  if (!state.couple) return '/inizio/collega';
  if (state.onboardingDone) return '/(tabs)/oggi';
  return state.couple.status === 'COMPLETE' ? '/inizio/progetti' : '/inizio/collega';
}
