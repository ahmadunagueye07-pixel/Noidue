import { describe, expect, it } from 'vitest';
import {
  addMonths,
  coupleDay,
  instantAt,
  isCalendarDate,
  localTime,
  previousDay,
  weekStart,
} from './day';

describe('coupleDay', () => {
  it('23:59 in Rome still belongs to the Rome day, not the UTC one', () => {
    expect(coupleDay(new Date('2026-12-15T22:59:00Z'), 'Europe/Rome')).toBe('2026-12-15');
  });
  it('00:01 in Rome is already the next day', () => {
    expect(coupleDay(new Date('2026-12-15T23:01:00Z'), 'Europe/Rome')).toBe('2026-12-16');
  });
});

describe('localTime', () => {
  it('follows summer time', () => {
    expect(localTime(new Date('2026-07-01T18:30:00Z'), 'Europe/Rome')).toBe('20:30');
  });
  it('follows winter time', () => {
    expect(localTime(new Date('2026-12-15T19:30:00Z'), 'Europe/Rome')).toBe('20:30');
  });
  it('writes midnight as 00:xx', () => {
    expect(localTime(new Date('2026-12-15T23:05:00Z'), 'Europe/Rome')).toBe('00:05');
  });
});

describe('previousDay', () => {
  it('crosses month ends', () => {
    expect(previousDay('2027-03-01')).toBe('2027-02-28');
    expect(previousDay('2028-03-01')).toBe('2028-02-29');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
  });
});

describe('addMonths', () => {
  it('keeps the day of the month', () => {
    expect(addMonths('2027-01-15', 1)).toBe('2027-02-15');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonths('2026-12-27', 12)).toBe('2027-12-27');
    expect(addMonths('2027-03-10', 0)).toBe('2027-03-10');
  });
  it('stops at the last day of a shorter month', () => {
    expect(addMonths('2026-08-31', 6)).toBe('2027-02-28');
    expect(addMonths('2027-08-31', 6)).toBe('2028-02-29');
    expect(addMonths('2027-01-31', 3)).toBe('2027-04-30');
  });
});

describe('instantAt', () => {
  const at = (day: string, hhmm: string, zone = 'Europe/Rome') =>
    instantAt(day, hhmm, zone).toISOString();
  it('is when the clocks of the couple show that time, winter and summer', () => {
    expect(at('2026-12-27', '20:30')).toBe('2026-12-27T19:30:00.000Z');
    expect(at('2026-07-14', '20:30')).toBe('2026-07-14T18:30:00.000Z');
    expect(at('2026-12-27', '20:30', 'America/New_York')).toBe('2026-12-28T01:30:00.000Z');
    expect(at('2026-12-27', '00:10', 'Asia/Tokyo')).toBe('2026-12-26T15:10:00.000Z');
  });
  it('is right on the two nights when the clocks change', () => {
    // Rome: 28 March 2027 (02:00 → 03:00), 31 October 2027 (03:00 → 02:00).
    expect(at('2027-03-28', '00:30')).toBe('2027-03-27T23:30:00.000Z');
    expect(at('2027-03-28', '20:30')).toBe('2027-03-28T18:30:00.000Z');
    expect(at('2027-10-31', '00:30')).toBe('2027-10-30T22:30:00.000Z');
    expect(at('2027-10-31', '20:30')).toBe('2027-10-31T19:30:00.000Z');
  });
});

describe('weekStart', () => {
  it('is the Monday of the week, Sunday included', () => {
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });
});

describe('isCalendarDate', () => {
  it('accepts real days only', () => {
    expect(isCalendarDate('2027-06-19')).toBe(true);
    expect(isCalendarDate('2028-02-29')).toBe(true);
    expect(isCalendarDate('2027-02-29')).toBe(false);
    expect(isCalendarDate('2027-13-01')).toBe(false);
    expect(isCalendarDate('19/06/2027')).toBe(false);
    expect(isCalendarDate('')).toBe(false);
  });
});
