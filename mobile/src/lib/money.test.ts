import { describe, expect, it } from 'vitest';
import { formatEuro, parseEuroInput } from './money';

describe('formatEuro', () => {
  it('writes euros the Italian way', () => {
    expect(formatEuro(240000)).toBe('2.400\u00a0€');
    expect(formatEuro(800000)).toBe('8.000\u00a0€');
    expect(formatEuro(128050)).toBe('1.280,50\u00a0€');
    expect(formatEuro(5)).toBe('0,05\u00a0€');
    expect(formatEuro(0)).toBe('0\u00a0€');
    expect(formatEuro(100_000_000)).toBe('1.000.000\u00a0€');
  });
});

describe('parseEuroInput', () => {
  it('reads what people type', () => {
    expect(parseEuroInput('1.280,50')).toBe(128050);
    expect(parseEuroInput('1280')).toBe(128000);
    expect(parseEuroInput('1280,5')).toBe(128050);
    expect(parseEuroInput('1.280')).toBe(128000);
    expect(parseEuroInput('12.50')).toBe(1250);
    expect(parseEuroInput('300 €')).toBe(30000);
    expect(parseEuroInput('€ 2 400')).toBe(240000);
    expect(parseEuroInput('0')).toBe(0);
  });
  it('refuses the rest, never NaN', () => {
    for (const bad of ['abc', '', ' ', '-5', '1,2,3', '12.5.6', '1.28,5', '1e5', '1.000,999'])
      expect(parseEuroInput(bad)).toBeNull();
    expect(parseEuroInput('1.000.001')).toBeNull();
  });
});
