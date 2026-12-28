import { describe, expect, it } from 'vitest';
import {
  DRIFT,
  EMBERS,
  HEART,
  LEFT_HALF,
  PAGE_MARGIN,
  RIGHT_HALF,
  SEAM,
  chain,
  easeOut,
  flight,
  heartLine,
  isNewHeart,
  track,
} from './cuori';

describe('the heart and its two halves', () => {
  it('are cut along one curve: each half closes on the seam', () => {
    const seam = SEAM.replace('M12 20.8 ', '');
    for (const half of [LEFT_HALF, RIGHT_HALF]) expect(half.endsWith(`${seam} Z`)).toBe(true);
    // The left half is drawn exactly as in the whole heart.
    expect(HEART.startsWith(LEFT_HALF.replace(` ${seam} Z`, ''))).toBe(true);
  });
});

describe('track', () => {
  it('plays a curve between two moments, with the points in order', () => {
    const t = track(0.2, 0.6, (p) => p * 100, 4);
    expect(t.inputRange.map((x) => Math.round(x * 100) / 100)).toEqual([0.2, 0.3, 0.4, 0.5, 0.6]);
    expect(t.outputRange).toEqual([0, 25, 50, 75, 100]);
  });

  it('plays several one after the other, the moments always growing', () => {
    const t = chain(
      track(0, 0.2, (p) => p, 2),
      track(0.2, 0.4, (p) => 1 - p, 2),
      track(0.6, 0.8, (p) => p * 5, 1),
    );
    for (let i = 1; i < t.inputRange.length; i++)
      expect(t.inputRange[i]!).toBeGreaterThan(t.inputRange[i - 1]!);
    expect(t.outputRange).toEqual([0, 0.5, 1, 0.5, 0, 0, 5]);
    expect(t.inputRange).toHaveLength(7);
  });

  it('eases out: fast first, then it settles', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(0.5)).toBeGreaterThan(0.8);
    expect(easeOut(1)).toBe(1);
  });
});

describe.each([
  // On cream, rose is pale already and the strong colours stay almost invisible;
  // on bordeaux, rose is the light one.
  ['behind the page', DRIFT, { rose: 0.7, other: 0.2, seconds: 20 }],
  ['inside the bordeaux card', EMBERS, { rose: 0.18, other: 0, seconds: 14 }],
])('the drift %s', (_, hearts, most) => {
  it('stays few, slow and pale', () => {
    expect(hearts.length).toBeLessThanOrEqual(8);
    for (const h of hearts) {
      expect(h.seconds).toBeGreaterThanOrEqual(most.seconds);
      expect(h.x).toBeGreaterThanOrEqual(0);
      expect(h.x).toBeLessThanOrEqual(1);
      expect(h.opacity).toBeLessThanOrEqual(h.tint === 'rose' ? most.rose : most.other);
    }
  });

  it('does not start all at the same height', () => {
    const at = hearts.map((h) => h.at).sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThan(0.05);
  });
});

describe('the drift behind a page', () => {
  it('keeps to the two margins, whole: never behind a word, never half under a card', () => {
    for (const h of DRIFT) {
      expect([0, 1]).toContain(h.x);
      expect(h.size / 2 + h.sway).toBeLessThanOrEqual(PAGE_MARGIN / 2);
    }
  });

  it('is on both sides', () => {
    expect(DRIFT.filter((h) => h.x === 0)).toHaveLength(DRIFT.length / 2);
  });
});

describe('a flight', () => {
  const hearts = flight(9, 400);

  it('goes up, within the room it has, and ends in time', () => {
    expect(hearts).toHaveLength(9);
    for (const h of hearts) {
      expect(h.dy).toBeLessThan(-100);
      expect(h.dy).toBeGreaterThanOrEqual(-400);
      expect(Math.abs(h.dx)).toBeLessThanOrEqual(96);
      expect(h.size).toBeLessThanOrEqual(24);
      expect(h.from).toBeGreaterThanOrEqual(0);
      expect(h.to).toBeLessThanOrEqual(1);
      expect(h.to - h.from).toBeGreaterThan(0.5);
    }
  });

  it('spreads on both sides, and never the same way twice', () => {
    const dx = hearts.map((h) => h.dx);
    expect(Math.min(...dx)).toBeLessThan(-40);
    expect(Math.max(...dx)).toBeGreaterThan(40);
    expect(new Set(dx).size).toBe(9);
  });
});

describe('a heart received', () => {
  it('is new once, and only if it is later than the last one seen', () => {
    const at = '2026-12-26T14:20:05.000Z';
    expect(isNewHeart(at, '')).toBe(true);
    expect(isNewHeart(at, at)).toBe(false);
    expect(isNewHeart(at, '2026-12-25T21:00:00.000Z')).toBe(true);
    expect(isNewHeart(null, '')).toBe(false);
    expect(isNewHeart(undefined, '')).toBe(false);
  });

  it('keeps its time under the greeting, with two figures', () => {
    const at = new Date(2026, 11, 26, 9, 5).toISOString();
    expect(heartLine('Marco', at)).toBe('Marco ti ha pensato · 09:05');
  });
});
