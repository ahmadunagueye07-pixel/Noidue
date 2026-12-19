import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { createOfflineQueue, type KeyValue, type QueueItem } from './queue';

function memoryKv(): KeyValue {
  const m = new Map<string, string>();
  return {
    getItem: async (k) => m.get(k) ?? null,
    setItem: async (k, v) => {
      m.set(k, v);
    },
  };
}

const item = (clientId: string): QueueItem => ({
  clientId,
  kind: 'answer',
  body: { day: '2026-12-15', text: 'ciao', clientId },
  createdAt: '2026-12-15T20:40:00.000Z',
});

describe('createOfflineQueue', () => {
  it('garde l’élément hors ligne, puis l’envoie avec le même clientId', async () => {
    const sent: string[] = [];
    let online = false;
    const q = createOfflineQueue({
      store: memoryKv(),
      send: async (i) => {
        if (!online) throw new ApiError('OFFLINE', 0);
        sent.push(i.clientId);
      },
    });
    await q.enqueue(item('c1'));
    expect(await q.flush()).toEqual({ sent: 0, left: 1 });
    online = true;
    expect(await q.flush()).toEqual({ sent: 1, left: 0 });
    expect(sent).toEqual(['c1']);
  });

  it('garde l’élément sur 5xx', async () => {
    const q = createOfflineQueue({
      store: memoryKv(),
      send: async () => {
        throw new ApiError('INTERNAL', 503);
      },
    });
    await q.enqueue(item('c1'));
    expect(await q.flush()).toEqual({ sent: 0, left: 1 });
  });

  it('un 401 rattrapé par le client (refresh) ne perd pas l’élément', async () => {
    // `send` passe par le client API, qui rafraîchit et rejoue : vu d'ici, c'est un succès.
    const send = vi.fn(async () => undefined);
    const q = createOfflineQueue({ store: memoryKv(), send });
    await q.enqueue(item('c1'));
    expect(await q.flush()).toEqual({ sent: 1, left: 0 });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ clientId: 'c1' }));
  });

  it('session expirée → l’élément reste pour après la reconnexion', async () => {
    const q = createOfflineQueue({
      store: memoryKv(),
      send: async () => {
        throw new ApiError('SESSION_EXPIRED', 401);
      },
    });
    await q.enqueue(item('c1'));
    expect(await q.flush()).toEqual({ sent: 0, left: 1 });
  });

  it('409 ALREADY_SEALED ou 4xx définitif → retiré', async () => {
    const q = createOfflineQueue({
      store: memoryKv(),
      send: async (i) => {
        throw new ApiError(
          i.clientId === 'a' ? 'ALREADY_SEALED' : 'INVALID_DAY',
          i.clientId === 'a' ? 409 : 400,
        );
      },
    });
    await q.enqueue(item('a'));
    await q.enqueue(item('b'));
    expect(await q.flush()).toEqual({ sent: 0, left: 0 });
    expect(await q.pending()).toEqual([]);
  });

  it('enqueue du même clientId deux fois → un seul élément', async () => {
    const q = createOfflineQueue({ store: memoryKv(), send: async () => undefined });
    await q.enqueue(item('c1'));
    await q.enqueue(item('c1'));
    expect(await q.pending()).toHaveLength(1);
  });

  it('flush concurrents → chaque élément envoyé une seule fois', async () => {
    const send = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
    const q = createOfflineQueue({ store: memoryKv(), send });
    await q.enqueue(item('c1'));
    await Promise.all([q.flush(), q.flush()]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('signale un élément refusé pour de bon (onDrop)', async () => {
    const dropped: string[] = [];
    const q = createOfflineQueue({
      store: memoryKv(),
      send: async () => {
        throw new ApiError('INVALID_DAY', 400);
      },
      onDrop: (i, code) => {
        dropped.push(`${i.clientId}:${code}`);
      },
    });
    await q.enqueue(item('c9'));
    expect(await q.flush()).toEqual({ sent: 0, left: 0 });
    expect(dropped).toEqual(['c9:INVALID_DAY']);
  });

  it('clear() vide la file (déconnexion)', async () => {
    const q = createOfflineQueue({ store: memoryKv(), send: async () => undefined });
    await q.enqueue(item('c1'));
    await q.clear();
    expect(await q.pending()).toEqual([]);
  });
});
