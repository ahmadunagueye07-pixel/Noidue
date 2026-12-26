import { describe, expect, it } from 'vitest';
import type { LifeProjectDTO } from '../api/types';
import {
  countdownLabel,
  nearestCountdowns,
  tileText,
  nextAnniversary,
  parseQuando,
  togetherLabel,
} from './countdown';

const TODAY = '2026-12-12';

function project(p: Partial<LifeProjectDTO>): LifeProjectDTO {
  return {
    id: p.title ?? 'p',
    type: 'ALTRO',
    title: 'Progetto',
    targetLabel: null,
    firstStep: null,
    targetDate: null,
    goalCents: null,
    savedCents: 0,
    discuss: false,
    steps: [],
    ...p,
  };
}

describe('parseQuando', () => {
  it('months, seasons and parts of a year', () => {
    expect(parseQuando('giugno 2027', TODAY)).toEqual({ date: '2027-06-01', approx: true });
    expect(parseQuando('Estate 2028', TODAY)).toEqual({ date: '2028-07-01', approx: true });
    expect(parseQuando('fine 2027', TODAY)).toEqual({ date: '2027-12-01', approx: true });
    expect(parseQuando('inizio 2028', TODAY)).toEqual({ date: '2028-02-01', approx: true });
    expect(parseQuando('nel 2029', TODAY)).toEqual({ date: '2029-06-15', approx: true });
    expect(parseQuando('agosto 2027', TODAY)).toEqual({ date: '2027-08-01', approx: true });
    expect(parseQuando('autunno', TODAY)).toEqual({ date: '2027-10-01', approx: true });
  });
  it('a month or a season without a year is the next one', () => {
    expect(parseQuando('maggio', TODAY)).toEqual({ date: '2027-05-01', approx: true });
    expect(parseQuando("entro l'estate", TODAY)).toEqual({ date: '2027-07-01', approx: true });
    expect(parseQuando('dicembre', '2026-11-20')).toEqual({ date: '2026-12-01', approx: true });
  });
  it('an exact day typed by hand', () => {
    expect(parseQuando('14/02/2027', TODAY)).toEqual({ date: '2027-02-14', approx: false });
  });
  it('relative, unknown or past: null', () => {
    expect(parseQuando('tra circa 18 mesi', TODAY)).toBeNull();
    expect(parseQuando('quando saremo pronti', TODAY)).toBeNull();
    expect(parseQuando('marzo 2026', TODAY)).toBeNull();
    expect(parseQuando('31/02/2027', TODAY)).toBeNull();
    expect(parseQuando('01/01/2020', TODAY)).toBeNull();
  });
});

describe('countdownLabel', () => {
  it('days for an exact date', () => {
    expect(countdownLabel({ targetDate: '2027-06-16', targetLabel: null }, TODAY)).toBe(
      'Tra 186 giorni',
    );
    expect(countdownLabel({ targetDate: '2026-12-13', targetLabel: null }, TODAY)).toBe('Domani');
    expect(countdownLabel({ targetDate: TODAY, targetLabel: null }, TODAY)).toBe('Oggi');
    expect(countdownLabel({ targetDate: '2026-12-11', targetLabel: null }, TODAY)).toBeNull();
  });
  it('an approximate duration for a date written by hand', () => {
    expect(countdownLabel({ targetDate: null, targetLabel: 'giugno 2027' }, TODAY)).toBe(
      'Tra circa 6 mesi',
    );
    expect(countdownLabel({ targetDate: null, targetLabel: 'fine 2027' }, TODAY)).toBe(
      'Tra circa un anno',
    );
    expect(countdownLabel({ targetDate: null, targetLabel: 'estate 2028' }, TODAY)).toBe(
      'Tra circa 19 mesi',
    );
    expect(countdownLabel({ targetDate: null, targetLabel: '2030' }, TODAY)).toBe(
      'Tra circa 4 anni',
    );
    expect(countdownLabel({ targetDate: null, targetLabel: 'dicembre' }, '2026-11-20')).toBe(
      'Tra poche settimane',
    );
  });
  it('a relative duration stays as written; nothing for free text', () => {
    expect(countdownLabel({ targetDate: null, targetLabel: 'tra circa 18 mesi' }, TODAY)).toBe(
      'Tra circa 18 mesi',
    );
    expect(countdownLabel({ targetDate: null, targetLabel: 'un giorno' }, TODAY)).toBeNull();
    expect(countdownLabel({ targetDate: null, targetLabel: null }, TODAY)).toBeNull();
  });
});

describe('togetherLabel', () => {
  it('years and months, the mockup way', () => {
    expect(togetherLabel('2025-08-07', TODAY)).toBe('Insieme da 1 anno e 4 mesi');
    expect(togetherLabel('2024-12-12', TODAY)).toBe('Insieme da 2 anni');
    expect(togetherLabel('2026-11-12', TODAY)).toBe('Insieme da 1 mese');
    expect(togetherLabel('2026-03-13', TODAY)).toBe('Insieme da 8 mesi');
  });
  it('days at the very beginning, nothing for the future', () => {
    expect(togetherLabel(TODAY, TODAY)).toBe('Insieme da oggi');
    expect(togetherLabel('2026-12-11', TODAY)).toBe('Insieme da 1 giorno');
    expect(togetherLabel('2026-11-20', TODAY)).toBe('Insieme da 22 giorni');
    expect(togetherLabel('2026-12-13', TODAY)).toBeNull();
  });
});

describe('nextAnniversary', () => {
  it('this year or next; today counts', () => {
    expect(nextAnniversary('2025-08-07', TODAY)).toEqual({ date: '2027-08-07', days: 238 });
    expect(nextAnniversary('2024-12-20', TODAY)).toEqual({ date: '2026-12-20', days: 8 });
    expect(nextAnniversary('2024-12-12', TODAY)).toEqual({ date: TODAY, days: 0 });
  });
  it('29 February is celebrated on the 28th in other years', () => {
    expect(nextAnniversary('2024-02-29', TODAY).date).toBe('2027-02-28');
    expect(nextAnniversary('2024-02-29', '2027-12-01').date).toBe('2028-02-29');
  });
  it('the very first day is not an anniversary', () => {
    expect(nextAnniversary(TODAY, TODAY).date).toBe('2027-12-12');
  });
});

describe('nearestCountdowns', () => {
  it('the three nearest: exact dates, the anniversary, and Natale within 30 days', () => {
    const tiles = nearestCountdowns(
      {
        since: '2025-08-07',
        projects: [
          project({ title: 'Matrimonio', type: 'MATRIMONIO', targetDate: '2027-06-16' }),
          project({ title: 'Lisbona', type: 'VIAGGIO', targetDate: '2027-01-07' }),
          project({ title: 'Casa', type: 'CASA', targetLabel: 'fine 2027' }),
          project({ title: 'Passato', targetDate: '2026-01-01' }),
          project({ title: 'Lontano', targetDate: '2030-01-01' }),
        ],
      },
      TODAY,
    );
    expect(tiles.map((t) => [t.label, t.days, t.icon])).toEqual([
      ['Natale', 13, 'NATALE'],
      ['Lisbona', 26, 'VIAGGIO'],
      ['Matrimonio', 186, 'MATRIMONIO'],
    ]);
    // Far from any holiday, the anniversary takes its place again.
    expect(
      nearestCountdowns(
        {
          since: '2025-08-07',
          projects: [project({ title: 'Lisbona', type: 'VIAGGIO', targetDate: '2026-10-20' })],
        },
        '2026-10-01',
      ).map((t) => [t.label, t.days, t.icon]),
    ).toEqual([
      ['Lisbona', 19, 'VIAGGIO'],
      ['Anniversario', 310, 'ANNIVERSARIO'],
    ]);
  });
  it('birthdays and the dates of the couple count too', () => {
    const tiles = nearestCountdowns(
      {
        since: null,
        projects: [],
        me: {
          id: 'g',
          firstName: 'Giulia',
          role: 'CREATOR',
          cycleShared: false,
          birthday: '10-20',
        },
        partner: { id: 'm', firstName: 'Marco', birthday: '10-03' },
        dates: [{ id: 'd1', title: 'Il primo bacio', monthDay: '10-10', year: 2019 }],
      },
      '2026-10-01',
    );
    expect(tiles.map((t) => [t.label, t.days, t.icon])).toEqual([
      ['Compleanno di Marco', 2, 'COMPLEANNO'],
      ['Il primo bacio', 9, 'DATA'],
      ['Il tuo compleanno', 19, 'COMPLEANNO'],
    ]);
  });
  it('nothing to count, and no holiday near: empty', () => {
    expect(nearestCountdowns({ since: null, projects: [] }, '2026-10-01')).toEqual([]);
  });
});

describe('tileText', () => {
  it('says the days left, tomorrow and today the Italian way', () => {
    expect(tileText({ days: 186, label: 'Matrimonio' })).toEqual({
      big: '186',
      unit: 'giorni',
      a11y: 'Matrimonio: tra 186 giorni',
    });
    expect(tileText({ days: 1, label: 'Lisbona' })).toEqual({
      big: '1',
      unit: 'giorno',
      a11y: 'Lisbona: domani',
    });
    expect(tileText({ days: 0, label: 'Anniversario' })).toEqual({
      big: 'Oggi',
      unit: null,
      a11y: 'Anniversario: oggi',
    });
  });
});
