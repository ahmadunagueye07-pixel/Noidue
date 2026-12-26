// The last space and evening seen, kept on the phone: the app opens on them at
// once, even with no network, then the server's answer replaces them. Erased
// with everything else at sign-out (state/account-data.ts).
import type { QueryClient } from '@tanstack/react-query';

/** What is kept. `daily`: worth showing again only on the day it was about. */
const KEPT: Record<string, { daily: boolean }> = {
  couple: { daily: false },
  today: { daily: true },
  giochi: { daily: true },
};

/**
 * First 12 characters of the SHA-256 of api/types.ts: a version of the app
 * that expects other fields never opens on what an older one wrote.
 */
export const SHAPE = 'aef9f3280e97';

/** Every key starts with it, to erase them together. */
export const SNAPSHOT_PREFIX = 'last:';

export interface SnapshotStore {
  get<T>(key: string, fallback: T): Promise<T>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
}

interface Snapshot {
  shape: string;
  data: unknown;
}

/** Before the first screen. `day`: the calendar day of the phone. */
export async function restoreSnapshots(
  qc: QueryClient,
  store: SnapshotStore,
  day: string,
): Promise<void> {
  await Promise.all(
    Object.entries(KEPT).map(async ([key, { daily }]) => {
      const s = await store.get<Snapshot | null>(SNAPSHOT_PREFIX + key, null);
      if (!s || s.shape !== SHAPE || !s.data) return;
      if (daily && (s.data as { day?: string }).day !== day) return;
      // Never fresh, even seconds later: the screen asks the server at once,
      // and says so when it cannot be reached.
      qc.setQueryData([key], s.data, { updatedAt: 0 });
    }),
  );
}

/** Writes each new answer down; returns what stops it. */
export function keepSnapshots(qc: QueryClient, store: SnapshotStore): () => void {
  const written = new Map<string, unknown>();
  return qc.getQueryCache().subscribe((e) => {
    if (e.type !== 'updated' || e.action.type !== 'success') return;
    const { queryKey, state } = e.query;
    const key = String(queryKey[0]);
    if (queryKey.length !== 1 || !(key in KEPT) || written.get(key) === state.data) return;
    written.set(key, state.data);
    const done = state.data
      ? store.set(SNAPSHOT_PREFIX + key, { shape: SHAPE, data: state.data } satisfies Snapshot)
      : store.remove(SNAPSHOT_PREFIX + key);
    // A full disk costs a slower next launch, nothing else.
    done.catch(() => undefined);
  });
}
