import type { CoupleState } from '../api/types';

export type EntryRoute =
  | '/inizio/accedi'
  | '/inizio/collega'
  | '/inizio/progetti'
  | '/(tabs)/oggi'
  | '/spazio-chiuso';

/** Où ouvrir l'app selon la session, le couple et l'onboarding. */
export function nextRoute(state: {
  session: boolean;
  couple: CoupleState | null;
  onboardingDone: boolean;
}): EntryRoute {
  if (!state.session) return '/inizio/accedi';
  if (!state.couple) return '/inizio/collega';
  // The partner left: the space waits for them, nothing else opens.
  if (state.couple.closed) return '/spazio-chiuso';
  if (state.onboardingDone) return '/(tabs)/oggi';
  return state.couple.status === 'COMPLETE' ? '/inizio/progetti' : '/inizio/collega';
}

/**
 * Ouverture depuis une notification (app fermée) : on va droit à l'écran
 * qu'elle annonce, mais seulement quand l'accueil mène de toute façon aux onglets.
 */
export type PushRoute =
  | '/(tabs)/domanda'
  | '/(tabs)/oggi'
  | '/(tabs)/giochi'
  | '/(tabs)/noi'
  | '/frase';

export function entryWithPush(
  entry: EntryRoute,
  pushRoute: PushRoute | null,
): EntryRoute | PushRoute {
  return entry === '/(tabs)/oggi' && pushRoute ? pushRoute : entry;
}
