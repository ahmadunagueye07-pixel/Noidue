import { describe, expect, it } from 'vitest';
import { addDays } from './day';
import { PUSH_COPY, ritualCopy } from './push';
import { callsTonight, daysAway, inTheHabit } from './rhythm';

describe('the rhythm of the evening call', () => {
  it('every evening for a week, then once a week for a month, then silence', () => {
    const called = Array.from({ length: 61 }, (_, away) => away).filter(callsTonight);
    expect(called).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 14, 21, 28]);
  });

  it('counts from the last sign, or from the day they joined', () => {
    expect(daysAway(undefined, '2026-12-10', '2026-12-15')).toBe(5);
    expect(daysAway({ seen: '2026-12-14', answered: null }, '2026-12-01', '2026-12-15')).toBe(1);
    // Back in a space that already had a history.
    expect(daysAway({ seen: '2026-11-20', answered: null }, '2026-12-14', '2026-12-15')).toBe(1);
    // A clock a little ahead never gives a negative number.
    expect(daysAway({ seen: '2026-12-16', answered: null }, '2026-12-01', '2026-12-15')).toBe(0);
  });

  it('the habit: an answer in the last three evenings, or a space just opened', () => {
    const on = (answered: string | null) => [{ seen: '2026-12-15', answered }, undefined];
    expect(inTheHabit(on('2026-12-12'), '2026-10-01', '2026-12-15')).toBe(true);
    expect(inTheHabit(on('2026-12-11'), '2026-10-01', '2026-12-15')).toBe(false);
    expect(inTheHabit(on(null), '2026-10-01', '2026-12-15')).toBe(false);
    expect(inTheHabit([undefined, undefined], '2026-12-13', '2026-12-15')).toBe(true);
    expect(inTheHabit([undefined, undefined], null, '2026-12-15')).toBe(false);
  });
});

describe('the words of the evening call', () => {
  const days = Array.from({ length: 40 }, (_, i) => addDays('2026-12-15', i));

  it('never the same two evenings running, ten different ones', () => {
    const titles = days.map((d) => ritualCopy(d, 'Marco').title);
    expect(titles.some((t, i) => i > 0 && t === titles[i - 1])).toBe(false);
    expect(new Set(titles).size).toBe(10);
  });

  it('without a first name, only the sentences that need none', () => {
    for (const d of days) {
      const c = ritualCopy(d, null);
      expect(`${c.title} ${c.body}`).not.toContain('{');
    }
    expect(days.some((d) => ritualCopy(d, '  ').title === PUSH_COPY.ritual.title)).toBe(true);
  });

  it('short, calm, and never a question of the catalogue', () => {
    for (const d of days) {
      const c = ritualCopy(d, 'Marco');
      expect(c.title.length).toBeLessThanOrEqual(42);
      expect(c.body.length).toBeLessThanOrEqual(60);
      expect(`${c.title}${c.body}`).not.toContain('!');
    }
  });
});
