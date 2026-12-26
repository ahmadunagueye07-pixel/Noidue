import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { keepSnapshots, restoreSnapshots, SHAPE, type SnapshotStore } from './snapshot';

function memoryStore(): SnapshotStore & { all: Map<string, unknown>; writes: number } {
  const all = new Map<string, unknown>();
  const s = {
    all,
    writes: 0,
    get: async <T>(k: string, fallback: T) => (all.has(k) ? (all.get(k) as T) : fallback),
    set: async (k: string, v: unknown) => {
      s.writes++;
      all.set(k, JSON.parse(JSON.stringify(v)));
    },
    remove: async (k: string) => {
      all.delete(k);
    },
  };
  return s;
}

const DAY = '2026-12-26';
const couple = { id: 'c1', status: 'COMPLETE' };
const today = { day: DAY, phase: 'EVENING' };

/** The app closed and opened again on the same phone. */
async function reopened(store: SnapshotStore, day = DAY) {
  const qc = new QueryClient();
  await restoreSnapshots(qc, store, day);
  return qc;
}

function keepSnapshotsNow(store: SnapshotStore) {
  const qc = new QueryClient();
  keepSnapshots(qc, store);
  qc.setQueryData(['couple'], couple);
}

describe('snapshots', () => {
  it('the app opens again on the last space and evening it showed', async () => {
    const store = memoryStore();
    const qc = new QueryClient();
    const stop = keepSnapshots(qc, store);
    qc.setQueryData(['couple'], couple);
    qc.setQueryData(['today'], today);
    qc.setQueryData(['garden'], [{ id: 'n1', text: 'mine only' }]);
    await new Promise((r) => setTimeout(r, 0));
    stop();
    const next = await reopened(store);
    expect(next.getQueryData(['couple'])).toEqual(couple);
    expect(next.getQueryData(['today'])).toEqual(today);
    // The secret garden and everything not listed never touch the disk.
    expect([...store.all.keys()].sort()).toEqual(['last:couple', 'last:today']);
  });

  it('even seconds later, the screen asks the server at once: a snapshot is never fresh', async () => {
    const store = memoryStore();
    keepSnapshotsNow(store);
    await new Promise((r) => setTimeout(r, 0));
    const qc = await reopened(store);
    const query = qc.getQueryCache().find({ queryKey: ['couple'] })!;
    expect(query.state.data).toEqual(couple);
    expect(query.isStaleByTime(15_000)).toBe(true);
  });

  it("yesterday's evening is not shown today; the space is", async () => {
    const store = memoryStore();
    await store.set('last:today', { shape: SHAPE, data: today });
    await store.set('last:couple', { shape: SHAPE, data: couple });
    const qc = await reopened(store, '2026-12-27');
    expect(qc.getQueryData(['today'])).toBeUndefined();
    expect(qc.getQueryData(['couple'])).toEqual(couple);
  });

  it('forgets a space that is gone, and what another version of the app wrote', async () => {
    const store = memoryStore();
    const qc = new QueryClient();
    keepSnapshots(qc, store);
    qc.setQueryData(['couple'], couple);
    qc.setQueryData(['couple'], null);
    await new Promise((r) => setTimeout(r, 0));
    expect(store.all.size).toBe(0);
    await store.set('last:couple', { shape: 'older', data: { id: 'c1' } });
    await store.set('last:today', 'not even an object');
    const next = await reopened(store);
    expect(next.getQueryData(['couple'])).toBeUndefined();
    expect(next.getQueryData(['today'])).toBeUndefined();
  });

  it('does not write again what did not change', async () => {
    const store = memoryStore();
    const qc = new QueryClient();
    keepSnapshots(qc, store);
    qc.setQueryData(['couple'], couple);
    qc.setQueryData(['couple'], { ...couple });
    await new Promise((r) => setTimeout(r, 0));
    expect(store.writes).toBe(1);
  });

  it('SHAPE follows api/types.ts: a changed type never reads an old snapshot', () => {
    const now = createHash('sha256')
      .update(readFileSync(new URL('../api/types.ts', import.meta.url)))
      .digest('hex')
      .slice(0, 12);
    expect(SHAPE, 'api/types.ts changed: copy the new value into state/snapshot.ts').toBe(now);
  });
});
