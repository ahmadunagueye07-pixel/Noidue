import { describe, expect, it } from 'vitest';
import { fitSize, wordEm } from './fit';

describe('wordEm', () => {
  it('matches the font (measured in the app: 84.1 px at 14 for « Anniversario »)', () => {
    expect(wordEm('Anniversario') * 14).toBeCloseTo(84.1, 0);
    expect(wordEm('appuntamento') * 14).toBeCloseTo(97.2, 0);
    expect(wordEm('Ferragosto') * 14).toBeCloseTo(72.2, 0);
  });
});

describe('fitSize', () => {
  it('the largest size at which no word is cut in the middle', () => {
    // A tile on a 390 pt phone, then on a 360 dp one.
    expect(fitSize('Anniversario', 84)).toBe(13);
    expect(fitSize('Anniversario', 74)).toBe(12);
    expect(fitSize('Natale', 74)).toBe(14);
    // Only the longest word counts: the others wrap on their spaces.
    expect(fitSize('Compleanno di Marco', 84)).toBe(13);
    expect(fitSize('Il primo appuntamento', 84)).toBe(11);
  });
  it('a word too long for any size takes the smallest', () => {
    expect(fitSize('Internazionalizzazione', 60)).toBe(11);
  });
  it('an emoji or another alphabet counts wide', () => {
    expect(fitSize('💍💍💍💍💍💍', 84)).toBe(12);
    expect(fitSize('', 84)).toBe(14);
  });
});
