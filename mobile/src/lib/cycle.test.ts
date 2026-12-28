import { describe, expect, it } from 'vitest';
import { inDays, isValidCycle, latestStart, nextStart, shareBody } from './cycle';
import { daysBetween } from './dates';

describe('cycle', () => {
  it('same rule as the server', () => {
    expect(nextStart('2026-11-21', 28, '2026-12-12')).toBe('2026-12-19');
    expect(nextStart('2026-11-14', 28, '2026-12-12')).toBe('2026-12-12');
    expect(nextStart('2026-12-20', 30, '2027-01-25')).toBe('2027-02-18');
  });
  it('words for the card', () => {
    expect(inDays(7)).toBe('tra 7 giorni');
    expect(inDays(1)).toBe('domani');
    expect(inDays(0)).toBe('oggi');
  });
  it('a start in the future, an old start or an odd length is refused', () => {
    expect(isValidCycle({ lastStart: '2026-11-21', length: 28 }, '2026-12-12')).toBe(true);
    expect(isValidCycle({ lastStart: '2026-12-13', length: 28 }, '2026-12-12')).toBe(false);
    expect(isValidCycle({ lastStart: '2025-11-01', length: 28 }, '2026-12-12')).toBe(false);
    expect(isValidCycle({ lastStart: '2026-11-21', length: 45 }, '2026-12-12')).toBe(false);
  });
});

describe('latestStart', () => {
  it('rolls an old entry forward to the last start before today', () => {
    const c = { lastStart: '2025-01-01', length: 28 };
    const today = '2026-12-12';
    const last = latestStart(c, today);
    expect(last <= today).toBe(true);
    expect(daysBetween(last, today)).toBeLessThan(28);
    expect(nextStart(last, 28, today)).toBe(nextStart(c.lastStart, 28, today));
    expect(isValidCycle({ lastStart: last, length: 28 }, today)).toBe(true);
  });

  it('a start today or recent stays as it is', () => {
    expect(latestStart({ lastStart: '2026-12-12', length: 28 }, '2026-12-12')).toBe('2026-12-12');
    expect(latestStart({ lastStart: '2026-11-21', length: 28 }, '2026-12-12')).toBe('2026-11-21');
  });
});

describe('shareBody', () => {
  it("rolls forward with the couple's day, never the phone's (a phone a day ahead)", () => {
    const c = { lastStart: '2026-11-21', length: 28 };
    // Rome is still on the 18th while Tokyo already lives the 19th, a new start.
    expect(shareBody(c, '2026-12-18')).toEqual({
      lastStart: '2026-11-21',
      length: 28,
      consent: true,
    });
    expect(shareBody(c, '2026-12-19').lastStart).toBe('2026-12-19');
  });

  it('never sends a start after the day it is given', () => {
    for (const today of ['2026-12-01', '2026-12-18', '2027-03-04'])
      expect(shareBody({ lastStart: '2026-11-21', length: 30 }, today).lastStart <= today).toBe(
        true,
      );
  });
});
