import { describe, expect, it } from 'vitest';
import { effectiveRitualTime, planRitualTimeChange, ritualTimeFromTomorrow } from './ritual-time';

const rome = (hhmm: string, day = '2026-12-15') => new Date(`${day}T${hhmm}:00+01:00`);
const clock = (ritualTime = '20:30') => ({
  ritualTime,
  ritualTimePrev: null,
  ritualTimeChangedDay: null,
  timezone: 'Europe/Rome',
});

describe('planRitualTimeChange', () => {
  it('before tonight’s question: the new time counts from tonight', () => {
    const p = planRitualTimeChange(clock(), '21:30', rome('19:00'));
    expect(p).toEqual({
      ritualTime: '21:30',
      ritualTimePrev: null,
      ritualTimeChangedDay: null,
      fromTomorrow: false,
    });
    expect(effectiveRitualTime(p, '2026-12-15')).toBe('21:30');
  });

  it('after tonight’s question (20:45): tonight stays 20:30, tomorrow 21:30', () => {
    const p = planRitualTimeChange(clock(), '21:30', rome('20:45'));
    expect(p.fromTomorrow).toBe(true);
    expect(effectiveRitualTime(p, '2026-12-15')).toBe('20:30');
    expect(effectiveRitualTime(p, '2026-12-16')).toBe('21:30');
    expect(ritualTimeFromTomorrow(p, '2026-12-15')).toBe(true);
    expect(ritualTimeFromTomorrow(p, '2026-12-16')).toBe(false);
  });

  it('a new time already past (19:00 → 18:00) waits for tomorrow: no question pops up', () => {
    const p = planRitualTimeChange(clock(), '18:00', rome('19:00'));
    expect(p.fromTomorrow).toBe(true);
    expect(effectiveRitualTime(p, '2026-12-15')).toBe('20:30');
    expect(effectiveRitualTime(p, '2026-12-16')).toBe('18:00');
  });

  it('two changes the same evening keep tonight’s time', () => {
    const first = planRitualTimeChange(clock(), '21:30', rome('20:45'));
    const second = planRitualTimeChange(
      { ...first, timezone: 'Europe/Rome' },
      '22:00',
      rome('20:50'),
    );
    expect(effectiveRitualTime(second, '2026-12-15')).toBe('20:30');
    expect(effectiveRitualTime(second, '2026-12-16')).toBe('22:00');
  });

  it('going back to tonight’s time cancels the pending change', () => {
    const first = planRitualTimeChange(clock(), '21:30', rome('20:45'));
    const back = planRitualTimeChange(
      { ...first, timezone: 'Europe/Rome' },
      '20:30',
      rome('20:50'),
    );
    expect(back.fromTomorrow).toBe(false);
    expect(ritualTimeFromTomorrow(back, '2026-12-15')).toBe(false);
  });
});
