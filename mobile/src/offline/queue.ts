// File hors ligne : une réponse ou une humeur écrite sans réseau n'est jamais
// perdue. Chaque élément garde son clientId, donc un renvoi ne crée jamais de
// doublon côté serveur (Answer.clientId est unique).
import { ApiError } from '../api/client';

export interface QueueItem {
  clientId: string;
  kind: 'answer' | 'mood';
  body: unknown;
  createdAt: string;
}

export interface KeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface OfflineQueue {
  enqueue(item: QueueItem): Promise<void>;
  flush(): Promise<{ sent: number; left: number }>;
  pending(): Promise<QueueItem[]>;
  /** À la déconnexion : rien ne doit partir avec le compte suivant. */
  clear(): Promise<void>;
}

const KEY = 'noidue.offline-queue.v1';

/** Faut-il garder l'élément pour réessayer plus tard ? */
function isRetryable(err: unknown): boolean {
  if (!(err instanceof ApiError)) return true;
  // 401: signed out. Signing in decides: sent then, or wiped with another account.
  if (err.code === 'OFFLINE' || err.status === 401) return true;
  if (err.status === 429 || err.status >= 500) return true;
  return false; // 409 ALREADY_SEALED, 400, 404… : définitif.
}

export function createOfflineQueue(deps: {
  store: KeyValue;
  send: (item: QueueItem) => Promise<void>;
  /** Le serveur a refusé l'élément pour de bon : l'écran doit le dire. */
  onDrop?: (item: QueueItem, code: string) => Promise<void> | void;
}): OfflineQueue {
  let flushing: Promise<{ sent: number; left: number }> | null = null;

  async function read(): Promise<QueueItem[]> {
    const raw = await deps.store.getItem(KEY);
    if (!raw) return [];
    try {
      const v = JSON.parse(raw) as unknown;
      return Array.isArray(v) ? (v as QueueItem[]) : [];
    } catch {
      return [];
    }
  }

  // Reading the list then writing it back takes two steps: one change at a
  // time, or an answer written while another one leaves would be lost.
  let turn: Promise<unknown> = Promise.resolve();
  function change(edit: (items: QueueItem[]) => QueueItem[]): Promise<void> {
    const mine = turn.then(async () => {
      const items = await read();
      const next = edit(items);
      if (next !== items) await deps.store.setItem(KEY, JSON.stringify(next));
    });
    turn = mine.catch(() => undefined);
    return mine;
  }

  async function runFlush(): Promise<{ sent: number; left: number }> {
    let sent = 0;
    for (const item of await read()) {
      let done = false;
      try {
        await deps.send(item);
        sent++;
        done = true;
      } catch (err) {
        done = !isRetryable(err);
        if (done) await deps.onDrop?.(item, err instanceof ApiError ? err.code : 'UNKNOWN');
      }
      if (done) await change((items) => items.filter((i) => i.clientId !== item.clientId));
    }
    return { sent, left: (await read()).length };
  }

  return {
    enqueue: (item) =>
      change((items) =>
        items.some((i) => i.clientId === item.clientId) ? items : [...items, item],
      ),
    flush() {
      if (!flushing) flushing = runFlush().finally(() => (flushing = null));
      return flushing;
    },
    pending: read,
    clear: () => change(() => []),
  };
}

/**
 * Before the evening is read: what was given without a network leaves first,
 * so that the answer already has it and the screen never goes back to the
 * mood of before. A slow send does not hold the reading back more than `ms`.
 */
export async function sendWaiting(
  queue: Pick<OfflineQueue, 'pending' | 'flush'>,
  ms: number,
): Promise<void> {
  const items = await queue.pending().catch(() => []);
  if (!items.length) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    queue.flush().catch(() => undefined),
    new Promise((r) => (timer = setTimeout(() => r(null), ms))),
  ]);
  clearTimeout(timer);
}
