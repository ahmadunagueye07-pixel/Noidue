import { describe, expect, it } from 'vitest';
import { nextCycleStart } from './cycle-math';

describe('nextCycleStart', () => {
  it('rolls the last start forward until today or later', () => {
    expect(nextCycleStart('2026-11-21', 28, '2026-12-12')).toBe('2026-12-19');
    expect(nextCycleStart('2026-10-24', 28, '2026-12-12')).toBe('2026-12-19');
  });
  it('a start falling today is today', () => {
    expect(nextCycleStart('2026-11-14', 28, '2026-12-12')).toBe('2026-12-12');
    expect(nextCycleStart('2026-12-12', 30, '2026-12-12')).toBe('2026-12-12');
  });
  it('crosses months and years', () => {
    expect(nextCycleStart('2026-12-20', 30, '2027-01-25')).toBe('2027-02-18');
  });
});
