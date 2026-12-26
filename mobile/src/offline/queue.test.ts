import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { createOfflineQueue, sendWaiting, type KeyValue, type QueueItem } from './queue';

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

  /** A phone's storage takes a moment: two changes at once can cross. */
  function slowKv(): KeyValue {
    const kv = memoryKv();
    const pause = () => new Promise((r) => setTimeout(r, 5));
    return {
      getItem: async (k) => {
        await pause();
        return kv.getItem(k);
      },
      setItem: async (k, v) => {
        await pause();
        await kv.setItem(k, v);
      },
    };
  }

  it('an answer written while another one is leaving is not lost', async () => {
    let release = () => undefined as void;
    const leaving = new Promise<void>((r) => (release = r));
    const sent: string[] = [];
    const q = createOfflineQueue({
      store: slowKv(),
      send: async (i) => {
        if (i.clientId === 'c1') await leaving;
        sent.push(i.clientId);
      },
    });
    await q.enqueue(item('c1'));
    const first = q.flush();
    await new Promise((r) => setTimeout(r, 20));
    // At the very moment the first one is taken off the list.
    release();
    await Promise.all([q.enqueue(item('c2')), first]);
    expect((await q.pending()).map((i) => i.clientId)).toEqual(['c2']);
    await q.flush();
    expect(sent).toEqual(['c1', 'c2']);
  });

  it('two answers written at the same moment are both kept', async () => {
    const q = createOfflineQueue({ store: slowKv(), send: async () => undefined });
    await Promise.all([q.enqueue(item('c1')), q.enqueue(item('c2'))]);
    expect((await q.pending()).map((i) => i.clientId)).toEqual(['c1', 'c2']);
  });

  it('storage that fails once does not block what comes after', async () => {
    const kv = memoryKv();
    let broken = true;
    const q = createOfflineQueue({
      store: {
        getItem: kv.getItem,
        setItem: async (k, v) => {
          if (broken) throw new Error('disk');
          await kv.setItem(k, v);
        },
      },
      send: async () => undefined,
    });
    await expect(q.enqueue(item('c1'))).rejects.toThrow('disk');
    broken = false;
    await q.enqueue(item('c2'));
    expect((await q.pending()).map((i) => i.clientId)).toEqual(['c2']);
  });
});

describe('sendWaiting', () => {
  it('what waits has left before the evening is read', async () => {
    const steps: string[] = [];
    const q = createOfflineQueue({
      store: memoryKv(),
      send: async (i) => {
        await new Promise((r) => setTimeout(r, 5));
        steps.push(`sent ${i.clientId}`);
      },
    });
    await q.enqueue(item('c1'));
    await sendWaiting(q, 1_000);
    steps.push('read');
    expect(steps).toEqual(['sent c1', 'read']);
  });

  it('nothing waits: nothing is asked of the network', async () => {
    const send = vi.fn(async () => undefined);
    await sendWaiting(createOfflineQueue({ store: memoryKv(), send }), 1_000);
    expect(send).not.toHaveBeenCalled();
  });

  it('a send that never ends does not hold the reading back', async () => {
    const q = createOfflineQueue({ store: memoryKv(), send: () => new Promise(() => undefined) });
    await q.enqueue(item('c1'));
    const t0 = Date.now();
    await sendWaiting(q, 30);
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it('a phone whose storage fails still reads the evening', async () => {
    const broken = {
      pending: () => Promise.reject(new Error('disk')),
      flush: () => Promise.reject(new Error('disk')),
    };
    await expect(sendWaiting(broken, 30)).resolves.toBeUndefined();
  });
});
