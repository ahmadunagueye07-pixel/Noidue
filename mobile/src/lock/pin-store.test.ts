import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The keychain, in memory; SHA-256 and random bytes from Node.
const keychain = vi.hoisted(() => new Map<string, string>());
vi.mock('../lib/storage', () => ({
  secure: {
    get: async (k: string) => keychain.get(k) ?? null,
    set: async (k: string, v: string) => void keychain.set(k, v),
    remove: async (k: string) => void keychain.delete(k),
  },
}));
vi.mock('expo-crypto', async () => {
  const node = await import('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: async (_algorithm: string, data: string) =>
      node.createHash('sha256').update(data).digest('hex'),
    getRandomBytes: (n: number) => new Uint8Array(node.randomBytes(n)),
  };
});

import {
  checkPin,
  clearPin,
  hasPin,
  readFailures,
  recordFailure,
  resetFailures,
  savePause,
  savePin,
} from './pin-store';

const PIN = 'noidue.pin.v1';
const FAILURES = 'noidue.pinFailures.v1';

beforeEach(() => keychain.clear());

describe('pin-store', () => {
  it('keeps a salted SHA-256, never the code', async () => {
    await savePin('0427');
    const stored = JSON.parse(keychain.get(PIN) ?? '{}') as { salt: string; hash: string };
    expect(Object.keys(stored).sort()).toEqual(['hash', 'salt']);
    expect(stored.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(stored.hash).toBe(
      createHash('sha256').update(`noidue-pin:${stored.salt}:0427`).digest('hex'),
    );
  });

  it('a new salt each time: the same code never stores the same way', async () => {
    await savePin('0427');
    const first = keychain.get(PIN);
    await savePin('0427');
    expect(keychain.get(PIN)).not.toBe(first);
  });

  it('only the right code opens', async () => {
    expect(await checkPin('0427')).toBe(false); // no code yet
    await savePin('0427');
    expect(await hasPin()).toBe(true);
    expect(await checkPin('0427')).toBe(true);
    expect(await checkPin('0428')).toBe(false);
    expect(await checkPin('427')).toBe(false);
  });

  it('refuses to store something that is not four digits', async () => {
    await expect(savePin('12a4')).rejects.toThrow();
    expect(await hasPin()).toBe(false);
  });

  it('counts wrong codes with their time, and starts again on a new code', async () => {
    expect(await readFailures()).toEqual({ count: 0, at: 0, pauseMs: 0 });
    expect(await recordFailure(1_000)).toEqual({ count: 1, at: 1_000, pauseMs: 0 });
    expect(await recordFailure(2_000)).toEqual({ count: 2, at: 2_000, pauseMs: 0 });
    expect(await readFailures()).toEqual({ count: 2, at: 2_000, pauseMs: 0 });
    await savePin('8264');
    expect(await readFailures()).toEqual({ count: 0, at: 0, pauseMs: 0 });
    await recordFailure(3_000);
    await resetFailures();
    expect(await readFailures()).toEqual({ count: 0, at: 0, pauseMs: 0 });
  });

  it('the fifth wrong code starts a full minute; only time spent on the lock uses it up', async () => {
    for (let i = 1; i <= 4; i++) await recordFailure(i * 1_000);
    expect((await recordFailure(5_000)).pauseMs).toBe(60_000);
    expect(await savePause(42_000)).toEqual({ count: 5, at: 5_000, pauseMs: 42_000 });
    // Closing the app and moving the clock forward changes nothing stored.
    expect((await readFailures()).pauseMs).toBe(42_000);
    // Each further wrong code starts a full minute again.
    expect((await recordFailure(6_000)).pauseMs).toBe(60_000);
  });

  it('an entry written before the pause was stored waits the full minute', async () => {
    keychain.set(FAILURES, JSON.stringify({ count: 6, at: 1_000 }));
    expect(await readFailures()).toEqual({ count: 6, at: 1_000, pauseMs: 60_000 });
    keychain.set(FAILURES, JSON.stringify({ count: 6, at: 1_000, pauseMs: 999_999_999 }));
    expect((await readFailures()).pauseMs).toBe(60_000);
  });

  it('clearPin leaves nothing of the code behind', async () => {
    await savePin('0427');
    await recordFailure(1_000);
    await clearPin();
    expect(keychain.has(PIN)).toBe(false);
    expect(keychain.has(FAILURES)).toBe(false);
    expect(await hasPin()).toBe(false);
  });

  it('a damaged entry reads as nothing, never as an open door', async () => {
    keychain.set(PIN, 'not json');
    keychain.set(FAILURES, '{"count":"many"}');
    expect(await hasPin()).toBe(false);
    expect(await checkPin('0427')).toBe(false);
    expect(await readFailures()).toEqual({ count: 0, at: 0, pauseMs: 0 });
  });
});
