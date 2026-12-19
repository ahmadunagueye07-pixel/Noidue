import { describe, expect, it } from 'vitest';
import { LOCK_AFTER_MS, shouldLock } from './shouldLock';

describe('shouldLock', () => {
  it('ne verrouille jamais quand le verrou est désactivé', () => {
    expect(shouldLock(null, 1_000_000, false)).toBe(false);
    expect(shouldLock(0, 1_000_000, false)).toBe(false);
  });
  it("verrouille à l'ouverture", () => {
    expect(shouldLock(null, 5, true)).toBe(true);
  });
  it('5 minutes, comme décidé', () => {
    expect(LOCK_AFTER_MS).toBe(300_000);
  });
  it('laisse passer un retour rapide (≤ 5 min)', () => {
    expect(shouldLock(1_000, 1_000 + 300_000, true)).toBe(false);
  });
  it('verrouille au-delà de 5 min', () => {
    expect(shouldLock(1_000, 1_000 + 300_001, true)).toBe(true);
  });
  it("verrouille quand l'horloge a reculé", () => {
    expect(shouldLock(10_000, 5_000, true)).toBe(true);
  });
});
