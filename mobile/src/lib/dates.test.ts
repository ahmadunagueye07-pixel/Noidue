import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  formatItalianDate,
  greeting,
  isCalendarDate,
  localDay,
  longItalianDate,
  onDay,
  parseDateInput,
  shortItalianDate,
  toDateInput,
} from './dates';

describe('dates', () => {
  it('data italiana per esteso', () => {
    expect(formatItalianDate('2026-12-12')).toBe('Sabato 12 dicembre');
    expect(formatItalianDate('2026-12-15')).toBe('Martedì 15 dicembre');
    expect(formatItalianDate('2027-01-01')).toBe('Venerdì 1 gennaio');
  });
  it('data breve per l’archivio', () => {
    expect(shortItalianDate('2026-12-12')).toBe('12 dic');
  });
  it('a day after « al », « dal », « del »: « otto » and « undici » begin with a vowel', () => {
    expect(onDay('al', longItalianDate('2027-03-27'))).toBe('al 27 marzo 2027');
    expect(onDay('al', longItalianDate('2027-03-08'))).toBe("all'8 marzo 2027");
    expect(onDay('dal', longItalianDate('2027-01-11'))).toBe("dall'11 gennaio 2027");
    expect(onDay('del', shortItalianDate('2026-12-08'))).toBe("dell'8 dic");
    expect(onDay('del', shortItalianDate('2026-12-18'))).toBe('del 18 dic');
    // The first of a month is « il primo »; the tenth is not.
    expect(onDay('al', longItalianDate('2027-03-01'))).toBe('al 1° marzo 2027');
    expect(onDay('al', longItalianDate('2027-03-10'))).toBe('al 10 marzo 2027');
    expect(onDay('dal', '1')).toBe('dal 1°');
  });
  it('saluto secondo l’ora', () => {
    expect(greeting(8)).toBe('Buongiorno');
    // « Buon pomeriggio, Annamaria » does not hold on one line of a phone.
    expect(greeting(13)).toBe('Ciao');
    expect(greeting(17)).toBe('Ciao');
    expect(greeting(18)).toBe('Buonasera');
    expect(greeting(20)).toBe('Buonasera');
    expect(greeting(2)).toBe('Buonasera');
  });
});

describe('typing and counting days', () => {
  it('reads a date typed by hand, refuses impossible ones', () => {
    expect(parseDateInput('14/02/2024')).toBe('2024-02-14');
    expect(parseDateInput('7-8-2025')).toBe('2025-08-07');
    expect(parseDateInput('29.02.28')).toBe('2028-02-29');
    expect(parseDateInput('31/02/2027')).toBeNull();
    expect(parseDateInput('29/02/2027')).toBeNull();
    expect(parseDateInput('2027-02-14')).toBeNull();
    expect(parseDateInput('domani')).toBeNull();
  });
  it('round trip for an edit field', () => {
    expect(toDateInput('2027-02-14')).toBe('14/02/2027');
    expect(parseDateInput(toDateInput('2027-02-14'))).toBe('2027-02-14');
  });
  it('day arithmetic across months and leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-12', '2027-06-16')).toBe(186);
    expect(isCalendarDate('2027-02-29')).toBe(false);
  });
  it('long date and the phone’s day', () => {
    expect(longItalianDate('2026-08-07')).toBe('7 agosto 2026');
    expect(localDay(new Date(2026, 11, 19, 23, 30))).toBe('2026-12-19');
  });
});
