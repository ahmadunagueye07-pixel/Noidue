// Small hooks for the screens that follow the server: what they say while
// asking again, and the wheel of « pull to refresh ».
import { useQueryClient, type Query } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/** What the other phone changes at any moment: the evening, the space, the games. */
const LIVE_KEYS: unknown[] = ['today', 'couple', 'giochi'];
/** Read less than this ago: a tab that opens does not ask again. */
const JUST_READ_MS = 1_000;

/**
 * A tab opens, or comes back from another page: what my partner may have
 * changed meanwhile is asked again at once, without a wheel.
 */
export function useFreshOnFocus(): void {
  const qc = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      const old = (q: Query) =>
        q.isStale() ||
        (LIVE_KEYS.includes(q.queryKey[0]) && Date.now() - q.state.dataUpdatedAt > JUST_READ_MS);
      void qc.refetchQueries({ type: 'active', predicate: old }, { cancelRefetch: false });
    }, [qc]),
  );
}

/** The wheel never turns longer than this: past it, the screen's banner speaks. */
const PULL_MAX_MS = 12_000;

/** The wheel turns for a pull, never for a refresh the app does on its own. */
export function usePull(refresh: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(refresh);
  latest.current = refresh;
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    void Promise.race([
      latest.current().catch(() => undefined),
      new Promise((r) => (timer = setTimeout(() => r(null), PULL_MAX_MS))),
    ]).then(() => {
      clearTimeout(timer);
      setRefreshing(false);
    });
  }, []);
  return { refreshing, onRefresh };
}

/**
 * The error to show. A screen with nothing yet loses its error each time it
 * asks again, and would blink between the message and the skeleton: the last
 * one stays until there is an answer.
 */
export function useShownError(q: { data: unknown; error: unknown }): unknown {
  const [last, setLast] = useState<unknown>(null);
  if (q.error && q.error !== last) setLast(q.error);
  else if (!q.error && last && q.data !== undefined) setLast(null);
  return q.error ?? (q.data === undefined ? last : null);
}
