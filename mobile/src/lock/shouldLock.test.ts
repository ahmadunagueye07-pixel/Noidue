import { describe, expect, it } from 'vitest';
import { shouldLock } from './shouldLock';

describe('shouldLock', () => {
  it('ne verrouille jamais quand le verrou est désactivé', () => {
    expect(shouldLock(null, 1_000_000, false)).toBe(false);
    expect(shouldLock(0, 1_000_000, false)).toBe(false);
  });
  it("verrouille à l'ouverture", () => {
    expect(shouldLock(null, 5, true)).toBe(true);
  });
  it('laisse passer un retour rapide (≤ 30 s)', () => {
    expect(shouldLock(1_000, 31_000, true)).toBe(false);
  });
  it('verrouille au-delà de 30 s', () => {
    expect(shouldLock(1_000, 31_001, true)).toBe(true);
  });
});
