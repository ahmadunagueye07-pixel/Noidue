// « Réduire les animations » du téléphone : les boucles s'arrêtent, les
// mouvements deviennent de simples fondus. Lu une fois au démarrage puis suivi,
// pour qu'une animation qui part dès l'affichage connaisse déjà le réglage.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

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

/** A sheet comes up the last few points as the page behind it darkens. Once, on arrival. */
export function useRise(from = 48, duration = 260) {
  const still = useReducedMotion();
  const y = useRef(new Animated.Value(still ? 0 : from)).current;
  useEffect(() => {
    Animated.timing(y, {
      toValue: 0,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [y, duration]);
  return { transform: [{ translateY: y }] };
}

/**
 * What comes in on a page: a fade and a few points upwards, `delay` ms from the
 * moment it is put there. `delay` null: it is simply there. `here` once it has
 * come: until then it must not take a touch meant for what was in its place.
 */
export function useArrival(delay: number | null, { rise = 12, duration = 260 } = {}) {
  const still = useReducedMotion();
  // One arrival, decided as it is put on the page.
  const wait = useRef(still ? null : delay).current;
  const t = useRef(new Animated.Value(wait === null ? 1 : 0)).current;
  const [here, setHere] = useState(wait === null);
  useEffect(() => {
    if (wait === null) return;
    const come = Animated.timing(t, {
      toValue: 1,
      duration,
      delay: wait,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    come.start(() => setHere(true));
    return () => {
      come.stop();
      // Whatever cuts it short, it ends whole.
      t.setValue(1);
    };
  }, [t, wait, duration]);
  const style = {
    opacity: t,
    transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }],
  };
  return { t, here, style };
}
