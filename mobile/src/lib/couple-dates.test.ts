import { describe, expect, it } from 'vitest';
import {
  birthdayInput,
  DATE_IDEAS,
  dateInput,
  dateRows,
  daysText,
  isEditable,
  monthDayText,
  nextYearly,
  toDayMonthInput,
} from './couple-dates';

const me = { id: 'g', firstName: 'Giulia', role: 'CREATOR' as const, cycleShared: false };

describe('nextYearly', () => {
  it('today counts; a day gone comes back next year', () => {
    expect(nextYearly('12-21', '2026-12-21')).toEqual({ date: '2026-12-21', days: 0 });
    expect(nextYearly('12-22', '2026-12-21')).toEqual({ date: '2026-12-22', days: 1 });
    expect(nextYearly('12-20', '2026-12-21')).toEqual({ date: '2027-12-20', days: 364 });
  });
  it('the 29th of February: the 28th in a common year, the 29th in a leap year', () => {
    expect(nextYearly('02-29', '2027-01-01').date).toBe('2027-02-28');
    expect(nextYearly('02-29', '2027-03-01').date).toBe('2028-02-29');
    expect(nextYearly('02-29', '2028-02-29')).toEqual({ date: '2028-02-29', days: 0 });
  });
  it('a date still to come waits for its own year', () => {
    expect(nextYearly('06-12', '2026-12-21', 2028).date).toBe('2028-06-12');
    expect(nextYearly('06-12', '2026-12-21', 2019).date).toBe('2027-06-12');
  });
});

describe('dateRows', () => {
  it('everything that counts, nearest first, with its date in Italian', () => {
    const rows = dateRows(
      {
        since: '2024-12-22',
        me: { ...me, birthday: '03-07' },
        partner: { id: 'm', firstName: 'Marco', birthday: '12-30' },
        dates: [{ id: 'd1', title: 'Il primo bacio', monthDay: '04-20', year: 2019 }],
      },
      '2026-12-21',
    );
    expect(rows.map((r) => [r.kind, r.label, r.when, r.days])).toEqual([
      ['ANNIVERSARIO', 'Il vostro anniversario', '22 dicembre 2024', 1],
      ['FESTA', 'Natale', '25 dicembre', 4],
      ['COMPLEANNO', 'Compleanno di Marco', '30 dicembre', 9],
      ['FESTA', 'San Valentino', '14 febbraio', 55],
      ['MIO_COMPLEANNO', 'Il tuo compleanno', '7 marzo', 76],
      ['DATA', 'Il primo bacio', '20 aprile 2019', 120],
      ['FESTA', 'Ferragosto', '15 agosto', 237],
    ]);
    expect(rows.find((r) => r.kind === 'DATA')?.id).toBe('d1');
    // Each date has its picture; only the anniversary, my birthday and our dates change.
    expect(rows.map((r) => [r.icon, isEditable(r)])).toEqual([
      ['ANNIVERSARIO', true],
      ['NATALE', false],
      ['COMPLEANNO', false],
      ['SAN_VALENTINO', false],
      ['COMPLEANNO', true],
      ['DATA', true],
      ['FERRAGOSTO', false],
    ]);
  });
  it("the same day: the couple's own date before the holiday", () => {
    const rows = dateRows(
      { since: '2025-02-14', me: { ...me, birthday: null }, partner: null, dates: [] },
      '2026-12-21',
    );
    const valentine = rows.filter((r) => r.days === 55).map((r) => r.kind);
    expect(valentine).toEqual(['ANNIVERSARIO', 'FESTA']);
  });
  it('« Insieme da » today, or not given: no anniversary yet', () => {
    for (const since of ['2026-12-21', null]) {
      const rows = dateRows({ since, me: { ...me, birthday: null }, partner: null }, '2026-12-21');
      expect(rows.map((r) => r.kind)).toEqual(['FESTA', 'FESTA', 'FESTA']);
    }
  });
  it('a partner without a first name', () => {
    const rows = dateRows(
      { since: null, partner: { id: 'm', firstName: null, birthday: '01-05' } },
      '2026-12-21',
    );
    expect(rows.find((r) => r.kind === 'COMPLEANNO')?.label).toBe('Il suo compleanno');
  });
});

describe('texts', () => {
  it('days, dates, and dates to edit', () => {
    expect([daysText(0), daysText(1), daysText(12)]).toEqual(['Oggi', 'Domani', 'Tra 12 giorni']);
    expect(monthDayText('02-14')).toBe('14 febbraio');
    expect(monthDayText('04-20', 2019)).toBe('20 aprile 2019');
    expect(toDayMonthInput('02-14')).toBe('14/02');
    expect(toDayMonthInput('04-20', 2019)).toBe('20/04/2019');
  });
});

describe('dateInput', () => {
  it('a title, and a day with or without its year', () => {
    expect(dateInput('  Il primo   bacio ', '20/4/2019', '2026-12-21')).toEqual({
      ok: true,
      value: { title: 'Il primo bacio', date: '2019-04-20' },
    });
    expect(dateInput('Noi', '14.02', '2026-12-21')).toEqual({
      ok: true,
      value: { title: 'Noi', date: '02-14' },
    });
    expect(dateInput('Noi', '29/02', '2026-12-21')).toMatchObject({ ok: true });
    expect(dateInput('Il matrimonio', '12/06/2028', '2026-12-21')).toMatchObject({
      value: { date: '2028-06-12' },
    });
  });
  it('says what is wrong, in Italian', () => {
    expect(dateInput('', '14/02', '2026-12-21')).toMatchObject({ ok: false });
    expect(dateInput('x'.repeat(61), '14/02', '2026-12-21')).toMatchObject({ ok: false });
    for (const bad of ['31/02', '14', '14/13', 'domani', '29/02/2026', '14/02/19']) {
      expect(dateInput('Noi', bad, '2026-12-21'), bad).toEqual({
        ok: false,
        error: 'Scrivi la data così: 14/02, oppure 14/02/2019.',
      });
    }
    for (const bad of ['14/02/1899', '14/02/2037']) {
      expect(dateInput('Noi', bad, '2026-12-21')).toEqual({
        ok: false,
        error: "L'anno va dal 1900 a dieci anni da oggi.",
      });
    }
  });
});

describe('DATE_IDEAS', () => {
  it('fit a title, and say nothing of who is in the couple (no -i / -e endings)', () => {
    for (const idea of DATE_IDEAS) {
      expect(dateInput(idea, '14/02', '2026-12-21'), idea).toMatchObject({ ok: true });
      expect(idea, idea).not.toMatch(/\b(andati|andate|sposati|sposate|fidanzati|fidanzate)\b/);
    }
  });
});

describe('birthdayInput', () => {
  it('day and month; a year typed out of habit stays on the phone', () => {
    expect(birthdayInput('7/3')).toEqual({ ok: true, value: '03-07' });
    expect(birthdayInput('07/03/1994')).toEqual({ ok: true, value: '03-07' });
    expect(birthdayInput('29/02')).toEqual({ ok: true, value: '02-29' });
    expect(birthdayInput('31/04')).toMatchObject({ ok: false });
    expect(birthdayInput('')).toMatchObject({ ok: false });
  });
});
