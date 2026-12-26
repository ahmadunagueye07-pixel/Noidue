import { describe, expect, it } from 'vitest';
import { computeFlame, weekEvenings } from './flame';

const both = ['g', 'm'];
const rec = (day: string, present: string[], answered: string[] = []) => ({
  day,
  presentUserIds: present,
  answeredUserIds: answered,
});
const members: [string, string] = ['g', 'm'];

describe('computeFlame', () => {
  const four = [
    rec('2026-12-12', both),
    rec('2026-12-13', both),
    rec('2026-12-14', both),
    rec('2026-12-15', both),
  ];

  it('counts consecutive days where both were present, including today', () => {
    expect(computeFlame(four, '2026-12-15', members)).toEqual({
      days: 4,
      streak: 0,
      todayDone: true,
      atRisk: false,
      mePresent: true,
      partnerPresent: true,
    });
  });

  it('keeps yesterday’s flame alive (at risk) until today is done', () => {
    expect(computeFlame(four, '2026-12-16', members)).toMatchObject({
      days: 4,
      todayDone: false,
      atRisk: true,
    });
  });

  it('goes out after a full day without the ritual', () => {
    expect(computeFlame(four, '2026-12-17', members).days).toBe(0);
  });

  it('a day with only one partner breaks it', () => {
    const r = [
      rec('2026-12-12', both),
      rec('2026-12-13', ['g']),
      rec('2026-12-14', both),
      rec('2026-12-15', both),
    ];
    expect(computeFlame(r, '2026-12-15', members).days).toBe(2);
  });

  it('streak counts only days both answered', () => {
    const r = [
      rec('2026-12-13', both, both),
      rec('2026-12-14', both, ['g']),
      rec('2026-12-15', both, both),
    ];
    expect(computeFlame(r, '2026-12-15', members)).toMatchObject({ days: 3, streak: 1 });
  });

  it('no records: zero, at risk', () => {
    expect(computeFlame([], '2026-12-15', members)).toEqual({
      days: 0,
      streak: 0,
      todayDone: false,
      atRisk: true,
      mePresent: false,
      partnerPresent: false,
    });
  });

  it('tells who is already here today (a mood counts, not only an answer)', () => {
    const onlyPartner = [rec('2026-12-15', ['m'])];
    expect(computeFlame(onlyPartner, '2026-12-15', members)).toMatchObject({
      mePresent: false,
      partnerPresent: true,
      todayDone: false,
    });
    const onlyMe = [rec('2026-12-15', ['g'])];
    expect(computeFlame(onlyMe, '2026-12-15', members)).toMatchObject({
      mePresent: true,
      partnerPresent: false,
    });
  });
});

describe('weekEvenings', () => {
  it('Monday to Sunday, lit where both answered: being there is not enough', () => {
    const r = [
      rec('2026-12-13', both, both), // last Sunday: another week
      rec('2026-12-14', both, both),
      rec('2026-12-15', both, ['g']),
      rec('2026-12-16', both, both),
    ];
    expect(weekEvenings(r, '2026-12-16', members)).toEqual([
      { day: '2026-12-14', both: true },
      { day: '2026-12-15', both: false },
      { day: '2026-12-16', both: true },
      { day: '2026-12-17', both: false },
      { day: '2026-12-18', both: false },
      { day: '2026-12-19', both: false },
      { day: '2026-12-20', both: false },
    ]);
  });
});
