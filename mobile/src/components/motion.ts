// « Réduire les animations » du téléphone : les boucles s'arrêtent, les
// mouvements deviennent de simples fondus. Lu une fois au démarrage puis suivi,
// pour qu'une animation qui part dès l'affichage connaisse déjà le réglage.
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

let reduced = false;
let watching = false;
const listeners = new Set<() => void>();

function update(on: boolean) {
  if (on === reduced) return;
  reduced = on;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  if (!watching) {
    watching = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      .catch(() => undefined);
    AccessibilityInfo.addEventListener('reduceMotionChanged', update);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => reduced,
    () => false,
  );
}

/** Une feuille qui glisse, ou qui apparaît en fondu quand le mouvement est réduit. */
export function useSheetAnimation(): 'slide' | 'fade' {
  return useReducedMotion() ? 'fade' : 'slide';
}
