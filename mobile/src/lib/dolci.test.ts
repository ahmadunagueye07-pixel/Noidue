import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { SWEET_QUESTIONS, sweetQuestion } from './dolci';

describe('le domande dolci', () => {
  it('another one every day, and all of them before the first comes back', () => {
    const days = Array.from({ length: SWEET_QUESTIONS.length }, (_, i) => addDays('2026-12-26', i));
    expect(new Set(days.map((d) => sweetQuestion(d, 0))).size).toBe(SWEET_QUESTIONS.length);
    expect(sweetQuestion('2026-12-26', 1)).toBe(sweetQuestion('2026-12-27', 0));
    // A phone whose clock is wrong still gets a question.
    expect(SWEET_QUESTIONS).toContain(sweetQuestion('2020-02-29', 3));
  });

  it('enough of them, short, all different, for any couple', () => {
    expect(SWEET_QUESTIONS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(SWEET_QUESTIONS).size).toBe(SWEET_QUESTIONS.length);
    for (const q of SWEET_QUESTIONS) {
      expect(q.length, q).toBeLessThanOrEqual(80);
      expect(q).toMatch(/\?$/);
      expect(q).not.toMatch(/coccolato|stanco|solo\/a|contento|!/);
    }
  });
});
