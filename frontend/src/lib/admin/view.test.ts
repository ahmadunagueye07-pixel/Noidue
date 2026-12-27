import { describe, expect, it } from 'vitest';
import type { StageInfo } from '@/lib/server/noidue/admin/entry';
import { bandOf, stackOf } from './view';

describe('one bar in several parts', () => {
  it('each part begins where the one before ends', () => {
    expect(stackOf([60, 40, 0])).toEqual([
      { from: 0, size: 60 },
      { from: 60, size: 40 },
      { from: 100, size: 0 },
    ]);
  });

  it('the last part that is not empty goes to the end, whatever the rounding', () => {
    expect(stackOf([33.3, 33.3, 33.3])).toEqual([
      { from: 0, size: 33.3 },
      { from: 33.3, size: 33.3 },
      { from: 66.6, size: 33.4 },
    ]);
    expect(stackOf([0, 99.9, 0]).map((p) => p.size)).toEqual([0, 100, 0]);
    expect(stackOf([16.7, 16.7, 66.7])[2]).toEqual({ from: 33.4, size: 66.6 });
  });

  it('nobody yet: nothing is drawn', () => {
    expect(stackOf([0, 0]).map((p) => p.size)).toEqual([0, 0]);
  });
});

describe('where the numbers come from', () => {
  const beta: StageInfo = { stage: 'beta', trial: false, otherUrl: null };

  it('is said in the beta and on a trial server, never on the real one', () => {
    expect(bandOf(beta, 10, 'fr')).toContain('10 couples testeurs');
    expect(bandOf({ ...beta, trial: true, stage: 'production' }, 1, 'fr')).toContain('1 couple)');
    expect(bandOf({ ...beta, stage: 'production' }, 10, 'fr')).toBeNull();
  });

  it('before the numbers arrive, it is said without them', () => {
    expect(bandOf(beta, null, 'fr')).toBe(
      'Environnement bêta. Ces données ne passent jamais en production.',
    );
    expect(bandOf({ ...beta, trial: true }, null, 'it')).toBe(
      'Server di prova: le due viste mostrano gli stessi account di prova.',
    );
  });
});
